#!/usr/bin/env python3
"""Generate the sourced, card-free prototype dataset.

This is deliberately limited to the accepted seven-beat mainline. It contains
no member, project, publication, media-rights, or consent records.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "content" / "prototype-content.json"
APPROVED_AT = "2026-08-21T00:02:36+09:00"
RETRIEVED_AT = "2026-08-21T00:02:36+09:00"

records: dict[str, Any] = {
    "schemaVersion": "2.1.0",
    "datasetId": "dataset:grayscale-prototype-v1",
    "sources": [],
    "approvals": [],
    "domainTags": [],
    "members": [],
    "projects": [],
    "evidence": [],
    "claims": [],
    "copyBlocks": [],
    "rights": [],
    "consents": [],
    "media": [],
    "mediaVariants": [],
    "mediaAlternatives": [],
    "publications": [],
    "relations": [],
    "presentationEquivalents": [],
    "visualIntegrity": [],
    "stateBudgets": [],
    "capsules": [],
    "representationLinks": [],
    "mainlineBeats": [],
    "cardInsertionSlots": [],
    "overlayCardAssignments": [],
    "ports": [],
    "neutralBridges": [],
    "portCompatibility": [],
    "mainlineTransitions": [],
    "mainlinePaths": [],
    "releaseManifests": [],
    "transitionBehaviors": [],
    "validationArtifacts": [],
}


def approval(
    subject_id: str,
    subject_type: str,
    approval_type: str,
    approver: str = "Hermes technical source review",
) -> str:
    approval_id = f"approval:{subject_id.replace(':', '.')}.{approval_type}"
    records["approvals"].append(
        {
            "approvalId": approval_id,
            "subjectId": subject_id,
            "approvalType": approval_type,
            "approver": approver,
            "state": "approved",
            "approvedAt": APPROVED_AT,
            "subjectType": subject_type,
            "notes": "Approved for the card-free grayscale prototype; not a production release approval.",
        }
    )
    return approval_id


def source(
    source_id: str,
    source_type: str,
    locator: str,
    owner: str,
    precise: list[str],
    authored_at: str | None = None,
    retrieved_at: str | None = None,
) -> None:
    source_approval = approval(source_id, "source", "validation")
    item = {
        "sourceId": source_id,
        "sourceType": source_type,
        "canonicalLocator": locator,
        "publisherOrOwner": owner,
        "retrievedAt": retrieved_at or RETRIEVED_AT,
        "preciseLocators": precise,
        "availabilityState": "available",
        "verificationOwner": source_approval,
    }
    if authored_at:
        item["authoredAt"] = authored_at
    records["sources"].append(item)


source(
    "source:scenario-v2",
    "repository",
    "SCENARIO.md",
    "초정밀모델제어학회",
    [
        "Scroll model",
        "Seven-beat storyboard",
        "Handoff grammar",
        "Responsive and reduced-motion rules",
    ],
)
source(
    "source:html-forms",
    "web",
    "https://html.spec.whatwg.org/multipage/forms.html",
    "WHATWG",
    ["§4.10.1 Introduction", "§4.10.1.1 Writing a form's user interface"],
)
source(
    "source:rfc9110",
    "publication",
    "https://www.rfc-editor.org/rfc/rfc9110.html",
    "IETF",
    ["§1.1 Purpose", "§1.2 History and Evolution", "§7 Routing HTTP Messages"],
    "2022-06-01",
)
source(
    "source:rfc7567",
    "publication",
    "https://www.rfc-editor.org/rfc/rfc7567.html",
    "IETF",
    [
        "Abstract",
        "§1.2 Active Queue Management to Manage Latency",
        "§2 The Need for AQM",
    ],
    "2015-07-01",
)
source(
    "source:doe-datacenter-thermal",
    "publication",
    "http://www1.eere.energy.gov/femp/pdfs/fft_datacenter_learner.pdf",
    "U.S. Department of Energy Federal Energy Management Program",
    ["Glossary: Aisle", "Glossary: Cold Aisle", "Glossary: Close-Coupled Cooling"],
    retrieved_at="2026-08-21T01:05:01+09:00",
)
source(
    "source:amd-mi300",
    "web",
    "https://rocm.docs.amd.com/en/latest/reference/gpu-arch/mi300.html",
    "AMD",
    [
        "AMD Instinct MI300 Series microarchitecture",
        "MI300 architecture diagram",
        "Node-level architecture",
    ],
)
source(
    "source:nvidia-fabric-manager",
    "web",
    "https://docs.nvidia.com/datacenter/tesla/fabric-manager-user-guide/index.html",
    "NVIDIA",
    ["Overview", "NVSwitch-Based Systems", "The NVIDIA HGX H100 GPU Baseboard"],
    retrieved_at="2026-08-21T02:20:00+09:00",
)
source(
    "source:nvidia-nccl-collectives",
    "web",
    "https://docs.nvidia.com/deeplearning/nccl/user-guide/docs/usage/collectives.html",
    "NVIDIA",
    ["Collective Operations", "AllReduce"],
    retrieved_at="2026-08-21T02:20:00+09:00",
)
source(
    "source:nvidia-cuda-programming",
    "web",
    "https://docs.nvidia.com/cuda/cuda-programming-guide/03-advanced/advanced-kernel-programming.html",
    "NVIDIA",
    ["Hardware Multithreading", "SIMT Architecture"],
    retrieved_at="2026-08-21T02:20:00+09:00",
)
source(
    "source:nvidia-cuda-tiled-matmul",
    "web",
    "https://docs.nvidia.com/cuda/cuda-c-best-practices-guide/index.html#shared-memory-in-matrix-multiplication-c-ab",
    "NVIDIA",
    [
        "Shared Memory in Matrix Multiplication (C=AB)",
        "Improvement by reading additional data into shared memory",
    ],
    retrieved_at="2026-09-08T00:00:00+09:00",
)
source(
    "source:nvidia-cuda-samples-vectoradd",
    "repository",
    "https://github.com/NVIDIA/cuda-samples/blob/master/cpp/0_Introduction/vectorAdd/vectorAdd.cu",
    "NVIDIA",
    ["vectorAdd kernel definition", "global thread index", "vectorAdd launch"],
    retrieved_at="2026-08-21T12:30:00+09:00",
)
source(
    "source:nvidia-ptx",
    "web",
    "https://docs.nvidia.com/cuda/parallel-thread-execution/index.html",
    "NVIDIA",
    ["Introduction", "Goals of PTX", "PTX Machine Model"],
    retrieved_at="2026-08-21T02:20:00+09:00",
)
source(
    "source:vit",
    "publication",
    "https://arxiv.org/abs/2010.11929",
    "Dosovitskiy et al.",
    ["Abstract", "§1 Introduction", "§3.1 Vision Transformer"],
    "2021-06-03",
)
source(
    "source:attention",
    "publication",
    "https://arxiv.org/abs/1706.03762",
    "Vaswani et al.",
    ["§3.2 Attention", "§3.2.1 Scaled Dot-Product Attention"],
    "2023-08-02",
)
source(
    "source:combined-2d-3d",
    "publication",
    "https://arxiv.org/abs/2401.05438",
    "Hong et al.",
    ["Abstract", "§1.1 2D and 3D Visual Representations", "Design guidelines"],
    "2024-01-12",
)
source(
    "source:nist-ai-rmf",
    "publication",
    "https://doi.org/10.6028/NIST.AI.100-1",
    "National Institute of Standards and Technology",
    ["§5.1 GOVERN", "GOVERN 3.2", "Appendix C: Human-AI Interaction"],
    "2023-01-01",
)
source(
    "source:wcag22",
    "publication",
    "https://www.w3.org/TR/WCAG22/",
    "W3C",
    ["§1.3 Adaptable", "§1.4.10 Reflow", "§2.1 Keyboard Accessible", "§2.4 Navigable"],
    "2024-12-12",
)

BEATS = [
    {
        "key": "intent",
        "start": 0.00,
        "end": 0.09047619047619047,
        "media": "dom",
        "label": "Intent",
        "narrative": "Someone types a question: what limits how fast a model runs on one GPU? As it is typed, its parts are named: the question, its scope, and sending it. When it is sent, the text leaves the page as a request to a server.",
        "claim": "Web form controls accept user input that can be sent to a server for further processing.",
        "sources": ["source:html-forms", "source:scenario-v2"],
        "locator": "WHATWG HTML §4.10.1; SCENARIO.md Beat 1",
        "nonclaim": "The question is an example. Applications can send input in other ways, and many interface actions send nothing at all.",
        "entry_family": None,
        "exit_family": "edge",
    },
    {
        "key": "transport",
        "start": 0.09047619047619047,
        "end": 0.21428571428571427,
        "media": "precise_2d",
        "label": "Transport",
        "narrative": "The request goes to a gateway, which forwards it to a queue in front of the model server. It waits while earlier requests are sent on, and leaves the queue when the server has room for it.",
        "claim": "HTTP uses request/response messages and can route them through intermediaries; network devices may manage queues to control congestion and latency.",
        "sources": ["source:rfc9110", "source:rfc7567", "source:scenario-v2"],
        "locator": "RFC 9110 §§1.1, 7; RFC 7567 §§1.2, 2; SCENARIO.md Beat 2",
        "nonclaim": "The chart shows one simple path. Real deployments differ in how many intermediaries they use and how they schedule queued requests.",
        "entry_family": "line",
        "exit_family": "seam",
    },
    {
        "key": "machine",
        "start": 0.21428571428571427,
        "end": 0.6428571428571429,
        "media": "spatial_3d",
        "label": "Machine",
        "narrative": "The model server is one rack among many in a data center, in rows of racks along an aisle. Inside the server, an HGX H100 board links eight GPUs through four NVSwitch chips. When each GPU holds part of a result, AllReduce adds the parts together and leaves the same total on every GPU. Each GPU package places compute dies on top of I/O dies, next to stacks of high-bandwidth memory. A matrix multiply moves tiles of its inputs from that memory into shared memory beside the multiply-add units, and writes results back after a bounds check. The kernel shown is a 39-line CUDA teaching example for C = A × B in single precision. Each 16 × 16 block of threads loads one tile of A and one of B into shared memory, waits until all its threads have loaded, multiplies and adds, waits again, and repeats along K before storing its tile of C.",
        "claim": "Rack rows can define aisles for airflow management; an HGX H100 baseboard contains eight H100 GPUs and four NVSwitches; NCCL AllReduce returns the reduced result to every rank; CUDA shared-memory tiling allows a thread block to reuse matrix data, with synchronization coordinating shared-memory reads and writes; a separate MI300 package reference documents compute, I/O, and HBM relationships.",
        "sources": [
            "source:doe-datacenter-thermal",
            "source:nvidia-fabric-manager",
            "source:nvidia-nccl-collectives",
            "source:nvidia-cuda-programming",
            "source:nvidia-cuda-tiled-matmul",
            "source:nvidia-ptx",
            "source:amd-mi300",
            "source:scenario-v2",
        ],
        "locator": "DOE FEMP glossary; NVIDIA Fabric Manager Overview, NVSwitch-Based Systems, and HGX H100 baseboard; NCCL Collective Operations / AllReduce; CUDA Best Practices Guide Shared Memory in Matrix Multiplication (C=AB); CUDA Programming Guide Hardware Multithreading; PTX ISA Introduction and Goals; AMD MI300 architecture; SCENARIO.md Beat 3",
        "nonclaim": "Each part is drawn from its own sources, so together they do not describe one real system. The racks, board, package and datapath are simplified: sizes, counts and wiring are approximate. The rack lights and link flashes are decoration, not measured activity, and the ring shows the GPUs that take part in AllReduce, not how NCCL schedules the transfers. The datapath is a teaching drawing, not the circuit of any GPU. The kernel is a teaching example: it is not a tuned library routine, and its speed is not measured here.",
        "entry_family": "seam",
        "exit_family": "plane",
    },
    {
        "key": "representation",
        "start": 0.6428571428571429,
        "end": 0.7476190476190476,
        "media": "precise_2d",
        "label": "Encoding",
        "narrative": "Inside the model, inputs are cut into pieces first. Text is split into short pieces, an image into square patches, and audio into short windows. An encoder turns each piece into a vector of numbers; the drawing shows six of them, two per input.",
        "claim": "One established representation maps an image to a sequence of linear embeddings of image patches before Transformer processing.",
        "sources": ["source:vit", "source:combined-2d-3d", "source:scenario-v2"],
        "locator": "ViT §1 and §3.1; Hong et al. abstract and §1.1; SCENARIO.md Beat 4",
        "nonclaim": "Image patches are the sourced example. The text pieces, audio windows and vector shades are drawn for explanation; real tokenizers, encoders and vector sizes vary from model to model.",
        "entry_family": "plane",
        "exit_family": "axis",
    },
    {
        "key": "attention",
        "start": 0.7476190476190476,
        "end": 0.861904761904762,
        "media": "precise_2d",
        "label": "Attention",
        "narrative": "The six vectors pass through attention. Each position forms a query and compares it with the keys of itself and the positions before it. The comparison scores become weights, and the output for that position is the weighted sum of their values. Positions after it are masked, so it cannot use them.",
        "claim": "Scaled dot-product attention computes query-key compatibility, applies softmax weights, and returns a weighted sum of values.",
        "sources": ["source:attention", "source:scenario-v2"],
        "locator": "Attention Is All You Need §3.2.1; SCENARIO.md Beat 5",
        "nonclaim": "The drawing shows which positions can be used, not how strongly. Real attention computes a separate weight for every pair and runs many heads and layers.",
        "entry_family": "axis",
        "exit_family": "grid",
    },
    {
        "key": "action",
        "start": 0.861904761904762,
        "end": 0.9571428571428572,
        "media": "dom",
        "label": "Action",
        "narrative": "The model's output stops at a review step before anything uses it. A person responsible for the system decides whether it is used.",
        "claim": "Responsible AI governance distinguishes roles and responsibilities for human-AI configurations and oversight of deployed systems.",
        "sources": ["source:nist-ai-rmf", "source:scenario-v2"],
        "locator": "NIST AI RMF GOVERN 3.2 and Appendix C; SCENARIO.md Beat 6",
        "nonclaim": "A model's output does not act on its own. Who reviews it, and what they may approve, depends on the system and the organisation running it.",
        "entry_family": "grid",
        "exit_family": "edge",
    },
    {
        "key": "collective",
        "start": 0.9571428571428572,
        "end": 1.00,
        "media": "dom",
        "label": "Collective",
        "narrative": "The society's research areas follow the same steps, from networks and systems to model theory and evaluation. Member and publication records will be listed once they are confirmed.",
        "claim": "The final interface must remain keyboard operable, navigable, and reflowable rather than making the cinematic layer the only access path.",
        "sources": ["source:wcag22", "source:scenario-v2"],
        "locator": "WCAG 2.2 §§1.4.10, 2.1, 2.4; SCENARIO.md Beat 7",
        "nonclaim": "No members, affiliations, projects or publications are listed yet, and none are implied.",
        "entry_family": "edge",
        "exit_family": None,
    },
]

HANDOFFS = [
    (
        "intent",
        "transport",
        "The committed caret edge extends into an admission line without claiming that every intent becomes a request.",
        "The handoff is an editorial continuity device, not a literal conversion of a caret into a network path.",
    ),
    (
        "transport",
        "machine",
        "The selected route seam becomes a physical section edge to connect abstract routing with spatial infrastructure.",
        "The handoff does not claim that a depicted route uniquely determines a particular accelerator package.",
    ),
    (
        "machine",
        "representation",
        "A selected machine plane flattens into a representation plane while preserving one edge encoding.",
        "Flattening preserves visual orientation, not physical scale, topology, or causal equivalence.",
    ),
    (
        "representation",
        "attention",
        "Ordered representation units persist as the row on which query-key-value relationships are shown.",
        "Persistence of units does not claim that every representation uses this attention operation.",
    ),
    (
        "attention",
        "action",
        "The selected output relation resolves into an interface divider and an explicit responsibility boundary.",
        "A weighted output is not itself an authorized real-world action.",
    ),
    (
        "action",
        "collective",
        "The responsibility divider continues as the rail for direct, ordinary access to verified club records.",
        "The editorial sequence does not establish expertise, affiliation, or collaboration for any person.",
    ),
]


def add_copy(
    copy_id: str, category: str, text: str, claim_ids: list[str], source_ids: list[str]
) -> str:
    approval_id = approval(copy_id, "copy", "copy")
    records["copyBlocks"].append(
        {
            "copyId": copy_id,
            "category": category,
            "text": text,
            "claimRecordIds": claim_ids,
            "sourceRecordIds": source_ids,
            "preciseLocator": "Prototype editorial copy derived from the accepted storyboard and cited source records.",
            "approvalRecordIds": [approval_id],
            "editorialOwner": "Hermes",
            "visibleAttributionRule": "Source details remain available through the Sources panel; non-claims remain directly readable.",
        }
    )
    return copy_id


def add_technical_relation(
    owner_id: str,
    slug: str,
    claim_id: str,
    source_ids: list[str],
    endpoint_ids: list[str],
    relation_kind: str,
) -> str:
    evidence_id = f"evidence:{slug}.technical"
    records["evidence"].append(
        {
            "evidenceId": evidence_id,
            "ownerRecordId": owner_id,
            "evidenceType": "document",
            "sourceRecordIds": source_ids,
            "claimRecordIds": [claim_id],
            "approvalRecordIds": [approval(evidence_id, "evidence", "validation")],
            "validityState": "valid",
        }
    )
    relation_id = f"relation:{slug}.support"
    records["relations"].append(
        {
            "relationId": relation_id,
            "endpointIds": endpoint_ids,
            "relationKind": relation_kind,
            "evidenceIds": [evidence_id],
            "claimRecordIds": [claim_id],
            "sourceRecordIds": source_ids,
            "approvalRecordIds": [approval(relation_id, "relation", "relation")],
            "validityState": "valid",
            "displayCopyId": None,
        }
    )
    return relation_id


def add_equivalents(
    owner_id: str, slug: str, preserved_ids: list[str]
) -> tuple[str, str]:
    result = []
    for mode, rule in (
        (
            "mobile",
            "Recompose into a single-column stage with the same identity, order, claim, and non-claim; do not crop required meaning.",
        ),
        (
            "reduced_motion",
            "Show the authored end state and use discrete native-scroll changes with no continuous camera movement.",
        ),
    ):
        equivalent_id = f"equivalent:{slug}.{mode}"
        records["presentationEquivalents"].append(
            {
                "equivalentId": equivalent_id,
                "ownerId": owner_id,
                "mode": mode,
                "preservedRecordIds": preserved_ids,
                "presentationRule": rule,
                "detailsPath": "#sources",
                "approvalRecordIds": [
                    approval(equivalent_id, "presentation_equivalent", "presentation")
                ],
                "state": "approved",
            }
        )
        result.append(equivalent_id)
    return result[0], result[1]


beat_ids: list[str] = []
beat_by_key: dict[str, dict] = {}
for ordinal, beat in enumerate(BEATS, start=1):
    beat_id = f"beat:{beat['key']}"
    claim_id = f"claim:{beat['key']}.technical"
    records["claims"].append(
        {
            "claimId": claim_id,
            "entityId": beat_id,
            "claimType": "editorial"
            if beat["key"] in {"intent", "collective"}
            else "relation",
            "claimText": beat["claim"],
            "sourceRecordIds": beat["sources"],
            "preciseLocator": beat["locator"],
            "verifiedAt": APPROVED_AT,
            "verifier": "Hermes",
            "verificationState": "verified",
            "approvalRecordIds": [approval(claim_id, "claim", "claim")],
            "invalidationState": "active",
        }
    )
    label_id = add_copy(
        f"copy:{beat['key']}.label",
        "editorial_frame",
        beat["label"],
        [claim_id],
        ["source:scenario-v2"],
    )
    nonclaim_id = add_copy(
        f"copy:{beat['key']}.nonclaim",
        "explicit_nonclaim",
        beat["nonclaim"],
        [claim_id],
        beat["sources"],
    )
    relation_id = add_technical_relation(
        beat_id,
        beat["key"],
        claim_id,
        beat["sources"],
        [beat_id, beat["sources"][0]],
        "citation",
    )
    mobile_id, reduced_id = add_equivalents(
        beat_id, beat["key"], [beat_id, claim_id, nonclaim_id]
    )
    state_id = f"state:{beat['key']}"
    records["stateBudgets"].append(
        {
            "stateBudgetId": state_id,
            "identityRecordIds": [beat_id],
            "objectRecordIds": [label_id, nonclaim_id],
            "relationIds": [relation_id],
            "claimRecordIds": [claim_id],
            "detailsFieldsAndAccessPath": "Primary label and visual relationship stay visible; source and limitation copy are available at #sources.",
            "maxAnnotations": 2,
            "maxActiveSemanticColors": 1,
            "primaryMotion": "One reversible carrier transformation driven by normalized native-scroll progress.",
            "equivalentRecordIds": [mobile_id, reduced_id],
            "mobileHierarchy": "Carrier relationship, beat label, then limitation/source access.",
            "approvalRecordIds": [approval(state_id, "state_budget", "state_budget")],
            "state": "approved",
        }
    )
    beat_record = {
        "beatId": beat_id,
        "ordinal": ordinal,
        "beatKey": beat["key"],
        "progressStart": beat["start"],
        "progressEnd": beat["end"],
        "narrativeFunction": beat["narrative"],
        "primaryMediaMode": beat["media"],
        "claimRecordIds": [claim_id],
        "sourceRecordIds": beat["sources"],
        "explicitNonClaimCopyIds": [nonclaim_id],
        "entryPortIds": [],
        "exitPortIds": [],
        "stateBudgetIds": [state_id],
        "equivalentRecordIds": [mobile_id, reduced_id],
        "approvalRecordIds": [
            approval(
                beat_id,
                "mainline_beat",
                "storyboard",
                "Jihoon — first-draft creative acceptance",
            )
        ],
        "state": "approved",
        "visibleLabelCopyId": label_id,
    }
    records["mainlineBeats"].append(beat_record)
    beat_by_key[beat["key"]] = beat_record
    beat_ids.append(beat_id)

handoff_ids: list[str] = []
for index, (from_key, to_key, claim_text, nonclaim_text) in enumerate(
    HANDOFFS, start=1
):
    slug = f"{from_key}-{to_key}"
    handoff_id = f"handoff:{slug}"
    from_port_id = f"port:{slug}.out"
    to_port_id = f"port:{slug}.in"
    compatibility_id = f"compatibility:{slug}"
    claim_id = f"claim:{slug}.continuity"
    records["claims"].append(
        {
            "claimId": claim_id,
            "entityId": handoff_id,
            "claimType": "editorial",
            "claimText": claim_text,
            "sourceRecordIds": ["source:scenario-v2"],
            "preciseLocator": f"SCENARIO.md Handoff {index}",
            "verifiedAt": APPROVED_AT,
            "verifier": "Hermes",
            "verificationState": "verified",
            "approvalRecordIds": [approval(claim_id, "claim", "claim")],
            "invalidationState": "active",
        }
    )
    nonclaim_id = add_copy(
        f"copy:{slug}.nonclaim",
        "explicit_nonclaim",
        nonclaim_text,
        [claim_id],
        ["source:scenario-v2"],
    )
    relation_id = add_technical_relation(
        handoff_id,
        slug,
        claim_id,
        ["source:scenario-v2"],
        [f"beat:{from_key}", f"beat:{to_key}"],
        "continuation",
    )
    from_family = next(beat["exit_family"] for beat in BEATS if beat["key"] == from_key)
    to_family = next(beat["entry_family"] for beat in BEATS if beat["key"] == to_key)
    for port_id, owner, family, role in (
        (from_port_id, f"beat:{from_key}", from_family, "exit"),
        (to_port_id, f"beat:{to_key}", to_family, "entry"),
    ):
        records["ports"].append(
            {
                "portId": port_id,
                "ownerBeatId": owner,
                "family": family,
                "semanticOwnerId": owner,
                "matchingKey": "carrier-seam",
                "role": role,
                "geometryUnitsOrTransform": "Normalized viewport percentage endpoints; geometry is responsive and not a physical scale.",
                "compatibilityDirection": "bidirectional",
                "supportedMedia": ["dom", "precise_2d", "spatial_3d", "mixed"],
                "supportedViewports": ["desktop", "mobile", "reflow"],
                "supportedMotionModes": ["full", "reduced"],
                "sourceRecordIds": ["source:scenario-v2"],
                "validityState": "approved",
                "approvalRecordIds": [approval(port_id, "port", "transition")],
            }
        )
    beat_by_key[from_key]["exitPortIds"].append(from_port_id)
    beat_by_key[to_key]["entryPortIds"].append(to_port_id)
    records["portCompatibility"].append(
        {
            "compatibilityId": compatibility_id,
            "fromPortId": from_port_id,
            "toPortId": to_port_id,
            "direction": "bidirectional",
            "relationIds": [relation_id],
            "validatorVersion": "prototype-port-validator/1",
            "result": "compatible",
            "reason": "Both ports preserve the carrier-seam matching key and have approved desktop, mobile, reflow, full-motion, and reduced-motion equivalents.",
            "approvalRecordIds": [
                approval(compatibility_id, "compatibility", "transition")
            ],
            "state": "approved",
            "sourceRecordIds": ["source:scenario-v2"],
        }
    )
    mobile_id, reduced_id = add_equivalents(
        handoff_id, slug, [handoff_id, claim_id, nonclaim_id, from_port_id, to_port_id]
    )
    behavior_id = f"transition:{slug}"
    records["transitionBehaviors"].append(
        {
            "transitionBehaviorId": behavior_id,
            "forwardBehavior": claim_text,
            "reverseBehavior": "Apply the exact inverse geometry and restore the preceding beat without replaying an independent timeline.",
            "reducedMotionEquivalentId": reduced_id,
            "mobileEquivalentId": mobile_id,
            "sourceRecordIds": ["source:scenario-v2"],
            "approvalRecordIds": [
                approval(behavior_id, "transition_behavior", "transition")
            ],
            "state": "approved",
        }
    )
    state_id = f"state:{slug}"
    records["stateBudgets"].append(
        {
            "stateBudgetId": state_id,
            "identityRecordIds": [handoff_id],
            "objectRecordIds": [from_port_id, to_port_id, nonclaim_id],
            "relationIds": [relation_id],
            "claimRecordIds": [claim_id],
            "detailsFieldsAndAccessPath": "One carrier seam and one inherited relationship; the explicit non-claim remains available at #sources.",
            "maxAnnotations": 1,
            "maxActiveSemanticColors": 1,
            "primaryMotion": "One deterministic geometry interpolation between compatible ports.",
            "equivalentRecordIds": [mobile_id, reduced_id],
            "mobileHierarchy": "Preserve matching edge and semantic order; remove depth before removing meaning.",
            "approvalRecordIds": [approval(state_id, "state_budget", "state_budget")],
            "state": "approved",
        }
    )
    representation_ids: list[str] = []
    if slug in {"machine-representation", "representation-attention"}:
        link_id = f"representation:{slug}"
        source_ids = (
            ["source:combined-2d-3d", "source:scenario-v2"]
            if slug == "machine-representation"
            else ["source:attention", "source:scenario-v2"]
        )
        records["representationLinks"].append(
            {
                "representationLinkId": link_id,
                "entityId": f"beat:{from_key}",
                "fromRepresentationIds": [f"beat:{from_key}"],
                "toRepresentationIds": [f"beat:{to_key}"],
                "linkKind": "flattening"
                if slug == "machine-representation"
                else "preserved_encoding",
                "preservedEncoding": "The carrier seam and ordered object identity persist across the dimensional change.",
                "transformRule": claim_text,
                "intendedClaimIds": [claim_id],
                "explicitNonClaimCopyIds": [nonclaim_id],
                "sourceRecordIds": source_ids,
                "approvalRecordIds": [
                    approval(link_id, "representation_link", "visual_encoding")
                ],
                "state": "active",
            }
        )
        representation_ids.append(link_id)
    records["mainlineTransitions"].append(
        {
            "handoffId": handoff_id,
            "fromBeatId": f"beat:{from_key}",
            "toBeatId": f"beat:{to_key}",
            "claimRecordIds": [claim_id],
            "sourceRecordIds": ["source:scenario-v2"],
            "explicitNonClaimCopyIds": [nonclaim_id],
            "fromPortId": from_port_id,
            "toPortId": to_port_id,
            "compatibilityId": compatibility_id,
            "representationLinkIds": representation_ids,
            "stateBudgetIds": [state_id],
            "equivalentRecordIds": [mobile_id, reduced_id],
            "transitionBehaviorId": behavior_id,
            "approvalRecordIds": [
                approval(handoff_id, "mainline_transition", "transition")
            ],
            "state": "approved",
        }
    )
    handoff_ids.append(handoff_id)

# The first and last beats expose authored boundary ports so the path has a
# complete entry/exit contract without pretending there is an eighth beat.
for port_id, owner, role, family in (
    ("port:journey.entry", "beat:intent", "entry", "edge"),
    ("port:journey.exit", "beat:collective", "exit", "axis"),
):
    records["ports"].append(
        {
            "portId": port_id,
            "ownerBeatId": owner,
            "family": family,
            "role": role,
            "semanticOwnerId": owner,
            "matchingKey": "journey-boundary",
            "geometryUnitsOrTransform": "Normalized viewport percentage endpoints; geometry is responsive and not a physical scale.",
            "compatibilityDirection": "bidirectional",
            "supportedMedia": ["dom", "precise_2d"],
            "supportedViewports": ["desktop", "mobile", "reflow"],
            "supportedMotionModes": ["full", "reduced"],
            "sourceRecordIds": ["source:scenario-v2"],
            "approvalRecordIds": [approval(port_id, "port", "transition")],
            "validityState": "approved",
        }
    )
records["mainlineBeats"][0]["entryPortIds"].append("port:journey.entry")
records["mainlineBeats"][-1]["exitPortIds"].append("port:journey.exit")

path_id = "path:authored-mainline-v1"
records["mainlinePaths"].append(
    {
        "mainlinePathId": path_id,
        "version": "1.0.0-prototype",
        "storyboardVersion": "authored-signal-descent-v1",
        "beatIds": beat_ids,
        "handoffIds": handoff_ids,
        "slotIds": [],
        "selectionState": "approved",
        "approvalRecordIds": [
            approval(
                path_id,
                "mainline_path",
                "path",
                "Jihoon — first-draft creative acceptance",
            )
        ],
    }
)

OUT.parent.mkdir(parents=True, exist_ok=True)
OUT.write_text(
    json.dumps(records, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
)
print(OUT)
