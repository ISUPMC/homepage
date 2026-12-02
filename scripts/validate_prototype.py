#!/usr/bin/env python3
"""Validate schema conformance and cross-record prototype invariants."""

from __future__ import annotations

import json
import re
from pathlib import Path

import jsonschema

ROOT = Path(__file__).resolve().parents[1]
SCHEMA_PATH = ROOT / "content" / "schema.json"
DATA_PATH = ROOT / "content" / "prototype-content.json"
TYPED_ID = re.compile(
    r"^(dataset|source|approval|domain|member|project|evidence|claim|copy|rights|consent|media|variant|alternative|publication|relation|equivalent|visual|state|capsule|representation|beat|slot|assignment|port|bridge|compatibility|handoff|path|release|transition|validation):[A-Za-z0-9._-]+$"
)
EXPECTED_BEATS = ["intent", "transport", "machine", "representation", "attention", "action", "collective"]
EXPECTED_STOPS = [0, 0.09047619047619047, 0.21428571428571427, 0.6428571428571429, 0.7476190476190476, 0.861904761904762, 0.9571428571428572, 1]


def walk(value):
    if isinstance(value, dict):
        yield value
        for child in value.values():
            yield from walk(child)
    elif isinstance(value, list):
        for child in value:
            yield from walk(child)


def primary_id(record: dict) -> str | None:
    preferred = [key for key in record if key.endswith("Id") and key not in {"subjectId", "entityId", "ownerRecordId", "semanticOwnerId", "projectId", "assetId"}]
    for key in preferred:
        value = record[key]
        if isinstance(value, str) and TYPED_ID.fullmatch(value):
            return value
    return None


def validate() -> None:
    schema = json.loads(SCHEMA_PATH.read_text(encoding="utf-8"))
    data = json.loads(DATA_PATH.read_text(encoding="utf-8"))
    assert data["schemaVersion"] == "2.1.0"
    validator = jsonschema.Draft202012Validator(schema, format_checker=jsonschema.FormatChecker())
    errors = sorted(validator.iter_errors(data), key=lambda error: list(error.absolute_path))
    if errors:
        formatted = "\n".join(f"/{'/'.join(map(str, e.absolute_path))}: {e.message}" for e in errors)
        raise AssertionError(f"JSON Schema validation failed:\n{formatted}")

    all_ids = {data["datasetId"]}
    duplicates: list[str] = []
    records: list[dict] = []
    for value in data.values():
        if not isinstance(value, list):
            continue
        for record in value:
            if not isinstance(record, dict):
                continue
            records.append(record)
            record_id = primary_id(record)
            if not record_id:
                continue
            if record_id in all_ids:
                duplicates.append(record_id)
            all_ids.add(record_id)
    assert not duplicates, f"Duplicate typed IDs: {duplicates}"

    missing_refs: list[tuple[str, str]] = []
    for record in records:
        owner = primary_id(record) or "<root>"
        for node in walk(record):
            for key, value in node.items():
                values = value if isinstance(value, list) else [value]
                for candidate in values:
                    if isinstance(candidate, str) and TYPED_ID.fullmatch(candidate) and candidate not in all_ids:
                        missing_refs.append((owner, f"{key}={candidate}"))
    assert not missing_refs, f"Unresolved typed references: {missing_refs}"

    approval_by_id = {item["approvalId"]: item for item in data["approvals"]}
    for record in records:
        record_id = primary_id(record)
        for approval_id in record.get("approvalRecordIds", []):
            approval = approval_by_id[approval_id]
            assert approval["subjectId"] == record_id, f"{approval_id} targets {approval['subjectId']}, not {record_id}"
            assert approval["state"] == "approved", f"{approval_id} is not active approval"

    for source in data["sources"]:
        verification = approval_by_id[source["verificationOwner"]]
        assert verification["subjectId"] == source["sourceId"]
        assert verification["approvalType"] == "validation"
        assert verification["state"] == "approved"

    for evidence in data["evidence"]:
        assert "ownerRecordId" in evidence, f"{evidence['evidenceId']} is not technical-mainline evidence"
        assert "projectId" not in evidence and "memberIds" not in evidence
    hybrid_evidence = dict(data["evidence"][0])
    hybrid_evidence.update({"projectId": "project:invalid", "memberIds": ["member:invalid"]})
    assert not jsonschema.Draft202012Validator(schema["$defs"]["EvidenceRecord"]).is_valid(hybrid_evidence)

    beats = data["mainlineBeats"]
    assert [beat["beatKey"] for beat in beats] == EXPECTED_BEATS
    assert [beat["ordinal"] for beat in beats] == list(range(1, 8))
    actual_stops = [beats[0]["progressStart"], *[beat["progressEnd"] for beat in beats]]
    assert actual_stops == EXPECTED_STOPS, f"Unexpected progress partition: {actual_stops}"
    for left, right in zip(beats, beats[1:]):
        assert left["progressEnd"] == right["progressStart"], "Beat ranges must be contiguous"

    transitions = data["mainlineTransitions"]
    assert len(transitions) == 6
    for index, transition in enumerate(transitions):
        assert transition["fromBeatId"] == beats[index]["beatId"]
        assert transition["toBeatId"] == beats[index + 1]["beatId"]
        assert transition["explicitNonClaimCopyIds"], f"{transition['handoffId']} lacks explicit non-claim"
        compatibility = next(item for item in data["portCompatibility"] if item["compatibilityId"] == transition["compatibilityId"])
        assert compatibility["result"] == "compatible"
        assert compatibility["fromPortId"] == transition["fromPortId"]
        assert compatibility["toPortId"] == transition["toPortId"]
        assert compatibility["direction"] == "bidirectional"
        ports = {item["portId"]: item for item in data["ports"]}
        assert ports[transition["fromPortId"]]["ownerBeatId"] == transition["fromBeatId"]
        assert ports[transition["toPortId"]]["ownerBeatId"] == transition["toBeatId"]

    for beat in beats:
        assert beat["claimRecordIds"], f"{beat['beatId']} lacks technical claim"
        assert beat["explicitNonClaimCopyIds"], f"{beat['beatId']} lacks explicit non-claim"
        assert beat["sourceRecordIds"], f"{beat['beatId']} lacks sources"
        assert beat["state"] == "approved"

    equivalent_by_id = {item["equivalentId"]: item for item in data["presentationEquivalents"]}
    for budget in data["stateBudgets"]:
        modes = {equivalent_by_id[item]["mode"] for item in budget["equivalentRecordIds"]}
        assert {"mobile", "reduced_motion"}.issubset(modes), f"{budget['stateBudgetId']} lacks equivalent modes"
        assert budget["relationIds"], f"{budget['stateBudgetId']} has no authored relation"

    path = data["mainlinePaths"]
    assert len(path) == 1
    assert path[0]["beatIds"] == [beat["beatId"] for beat in beats]
    assert path[0]["handoffIds"] == [item["handoffId"] for item in transitions]
    assert path[0]["slotIds"] == []
    assert path[0]["selectionState"] == "approved"

    assert data["members"] == []
    assert data["projects"] == []
    assert data["capsules"] == []
    assert data["cardInsertionSlots"] == []
    assert data["overlayCardAssignments"] == []
    assert data["releaseManifests"] == []

    source_ids = {item["sourceId"] for item in data["sources"]}
    for claim in data["claims"]:
        assert claim["verificationState"] == "verified"
        assert claim["invalidationState"] == "active"
        assert set(claim["sourceRecordIds"]).issubset(source_ids)
        assert claim["preciseLocator"].strip()

    print(
        "VALIDATION_OK",
        f"beats={len(beats)}",
        f"handoffs={len(transitions)}",
        f"sources={len(data['sources'])}",
        f"claims={len(data['claims'])}",
        f"records={len(records)}",
    )


if __name__ == "__main__":
    validate()
