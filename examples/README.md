# Tiled FP32 matrix multiplication

`tiled_matmul.cu` is the original teaching kernel displayed by the journey. `tiled_matmul.json` contains the matching ordered-line/phase metadata. It computes row-major `C[M,N] = A[M,K] × B[K,N]` with 16×16 thread blocks and two shared tiles. The website’s RTL-style diagram is a conceptual explanation of these operations, not generated or vendor RTL.

Launch with `dim3 block(16,16)` and `dim3 grid((N+15)/16,(M+15)/16)`. Skip launch when M or N is zero; dimensions must be nonnegative and index products must fit signed int. Input/output buffers must not alias. The K=0 case writes zero. FP32 FMA rounding is not bitwise identical to a double-precision CPU reference.

Both block barriers are unconditional within the uniform tile loop. The first makes loaded tiles visible; the second prevents overwriting tiles before other threads have finished consuming them.

## Provenance and limits

Original edge-safe adaptation informed by NVIDIA’s [shared-memory matrix multiplication guidance](https://docs.nvidia.com/cuda/cuda-c-best-practices-guide/index.html#shared-memory-in-matrix-multiplication-c-ab). It is not a tuned GEMM implementation, cuBLAS replacement or benchmark. No Tensor Core, async-copy, warp-specialization or double-buffering claim is made.

## Verification

Compile the source with `nvcc -c examples/tiled_matmul.cu -o <task-temp>/tiled_matmul.o`. A bounded GPU correctness smoke test is `nvcc -arch=native scripts/check_tiled_matmul.cu -o <task-temp>/check-kernel && <task-temp>/check-kernel`. It checks eight small shapes against an independent double-precision reference, including partial tiles and K=0, and checks output guard storage. It does not measure performance.
