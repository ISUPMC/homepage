// Small correctness smoke test, not a benchmark. Build with nvcc.
#include <cuda_runtime.h>
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <vector>
#include "../examples/tiled_matmul.cu"
#define CUDA_OK(call) do { auto e=(call); if(e!=cudaSuccess) { \
  std::fprintf(stderr,"%s: %s\n",#call,cudaGetErrorString(e));return 1;} } while(0)
int main() {
  int devices=0; CUDA_OK(cudaGetDeviceCount(&devices));
  if(!devices) {std::fprintf(stderr,"No CUDA device; runtime unverified\n");return 77;}
  const int shapes[][3]={{1,1,1},{3,5,7},{16,16,16},{17,19,23},{31,7,33},{8,35,1},{4,9,0},{32,48,64}};
  double worst=0;
  for(const auto& shape:shapes) {
    int M=shape[0],N=shape[1],K=shape[2];
    std::vector<float>A(std::max(1,M*K)),B(std::max(1,K*N)),C(M*N);
    for(size_t i=0;i<A.size();i++)A[i]=float(int((i*7)%19)-9)/11;
    for(size_t i=0;i<B.size();i++)B[i]=float(int((i*5)%17)-8)/13;
    float *a,*b,*c;
    CUDA_OK(cudaMalloc(&a,A.size()*sizeof(float)));
    CUDA_OK(cudaMalloc(&b,B.size()*sizeof(float)));
    CUDA_OK(cudaMalloc(&c,(C.size()+16)*sizeof(float)));
    CUDA_OK(cudaMemcpy(a,A.data(),A.size()*sizeof(float),cudaMemcpyHostToDevice));
    CUDA_OK(cudaMemcpy(b,B.data(),B.size()*sizeof(float),cudaMemcpyHostToDevice));
    std::vector<float> guarded(C.size()+16,-12345.f);
    CUDA_OK(cudaMemcpy(c,guarded.data(),guarded.size()*sizeof(float),cudaMemcpyHostToDevice));
    matmul_tiled_fp32<<<dim3((N+15)/16,(M+15)/16),dim3(16,16)>>>(a,b,c,M,N,K);
    CUDA_OK(cudaGetLastError());CUDA_OK(cudaDeviceSynchronize());
    CUDA_OK(cudaMemcpy(guarded.data(),c,guarded.size()*sizeof(float),cudaMemcpyDeviceToHost));
    for(int row=0;row<M;row++)for(int col=0;col<N;col++) {
      double ref=0;for(int k=0;k<K;k++)ref+=double(A[row*K+k])*B[k*N+col];
      double error=std::abs(guarded[row*N+col]-ref);worst=std::max(worst,error);
      if(error>2e-5*(1+std::abs(ref))) {std::fprintf(stderr,"Mismatch %d,%d,%d at %d,%d\n",M,N,K,row,col);return 1;}
    }
    for(size_t i=C.size();i<guarded.size();i++)if(guarded[i]!=-12345.f)return 2;
    CUDA_OK(cudaFree(a));CUDA_OK(cudaFree(b));CUDA_OK(cudaFree(c));
  }
  std::printf("{\"cuda_shapes_passed\":8,\"max_abs_error\":%.9g,\"output_guard_preserved\":true,\"benchmark\":false}\n",worst);
}
