#include <math.h>
#define TILE 16
// Row-major: C[M,N] = A[M,K] * B[K,N]
// blockDim must be dim3(TILE, TILE).
__global__ void matmul_tiled_fp32(
    const float* __restrict__ A,
    const float* __restrict__ B,
    float* __restrict__ C,
    int M, int N, int K) {
  __shared__ float As[TILE][TILE];
  __shared__ float Bs[TILE][TILE];
  const int tx = int(threadIdx.x);
  const int ty = int(threadIdx.y);
  const int row = int(blockIdx.y) * blockDim.y + ty;
  const int col = int(blockIdx.x) * blockDim.x + tx;
  float acc = 0.0f;
  const int tileCount = (K + TILE - 1) / TILE;
  for (int tile = 0; tile < tileCount; ++tile) {
    // load one A and one B element per thread.
    const int tileBase = tile * TILE;
    const int aCol = tileBase + tx;
    const int bRow = tileBase + ty;
    As[ty][tx] =
        (row < M && aCol < K) ? A[row * K + aCol] : 0.0f;
    Bs[ty][tx] =
        (bRow < K && col < N) ? B[bRow * N + col] : 0.0f;
    // every thread reaches this barrier.
    __syncthreads();
    // reuse both tiles for TILE FP32 products.
    for (int k = 0; k < TILE; ++k) {
      acc = fmaf(As[ty][k], Bs[k][tx], acc);
    }
    __syncthreads();
  }
  // store only an in-range output coordinate.
  if (row < M && col < N) {
    C[row * N + col] = acc;
  }
}
