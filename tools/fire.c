// 3D fire and smoke simulation + volumetric ray marching, writes a flipbook. gcc -O3 -march=native -ffast-math -fopenmp
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
#define N 72
#define NN (N*N*N)
#define I(x,y,z) ((z)*N*N+(y)*N+(x))
typedef float *F; static F u,v,w,u0,v0,w0,d,d0,T,T0,p,p2,dv,ox,oy,oz,om,X0,Y0,Z0,t0; static F al(){return calloc(NN,4);}
static inline float cl(float a,float b,float c){return a<b?b:a>c?c:a;}
static float smp(F f,float x,float y,float z){x=cl(x,.5f,N-1.5f);y=cl(y,.5f,N-1.5f);z=cl(z,.5f,N-1.5f);int a=x,b=y,c=z;float s=x-a,t=y-b,r=z-c;int i=I(a,b,c);
 return (1-r)*((1-t)*((1-s)*f[i]+s*f[i+1])+t*((1-s)*f[i+N]+s*f[i+N+1]))+r*((1-t)*((1-s)*f[i+N*N]+s*f[i+N*N+1])+t*((1-s)*f[i+N*N+N]+s*f[i+N*N+N+1]));}
static void adv(F o,F s,float dt){
 #pragma omp parallel for
 for(int z=1;z<N-1;z++)for(int y=1;y<N-1;y++)for(int x=1;x<N-1;x++){int i=I(x,y,z);float X=x-dt*u0[i],Y=y-dt*v0[i],Z=z-dt*w0[i];float mx=x-.5f*dt*(u0[i]+smp(u0,X,Y,Z)),my=y-.5f*dt*(v0[i]+smp(v0,X,Y,Z)),mz=z-.5f*dt*(w0[i]+smp(w0,X,Y,Z));o[i]=smp(s,mx,my,mz);}}
static unsigned rs=1; static float rnd(){rs=rs*1664525u+1013904223u;return (rs>>8)/16777216.f;}
static float h3(int x,int y,int z){unsigned n=x*374761393u+y*668265263u+z*2147483647u;n=(n^(n>>13))*1274126177u;return ((n^(n>>16))&0xffff)/65535.f;}
static float vn(float x,float y,float z){int a=floorf(x),b=floorf(y),c=floorf(z);float s=x-a,t=y-b,r=z-c;s=s*s*(3-2*s);t=t*t*(3-2*t);r=r*r*(3-2*r);
 #define H(i,j,k) h3(a+i,b+j,c+k)
 return (1-r)*((1-t)*((1-s)*H(0,0,0)+s*H(1,0,0))+t*((1-s)*H(0,1,0)+s*H(1,1,0)))+r*((1-t)*((1-s)*H(0,0,1)+s*H(1,0,1))+t*((1-s)*H(0,1,1)+s*H(1,1,1)));}
static float fb(float x,float y,float z,int o){float s=0,a=.5;while(o--){s+=a*vn(x,y,z);x=x*2.03f+3.1f;y=y*2.03f+1.7f;z=z*2.03f+5.3f;a*=.5f;}return s;}
int main(int c,char**a){ // seed frames outfile res
 rs=atoi(a[1]);int fr=atoi(a[2]),R=atoi(a[4]);int sd=rs*7;F*all[]={&u,&v,&w,&u0,&v0,&w0,&d,&d0,&T,&T0,&p,&p2,&dv,&ox,&oy,&oz,&om,&X0,&Y0,&Z0,&t0};for(int i=0;i<21;i++)*all[i]=al();
 for(int z=0;z<N;z++)for(int y=0;y<N;y++)for(int x=0;x<N;x++){int i=I(x,y,z);X0[i]=x;Y0[i]=y;Z0[i]=z;}
 float cx=N*.5f,cy=N*.47f;int nb=46;
 for(int b=0;b<nb;b++){float th=rnd()*6.283f,ph=acosf(2*rnd()-1),r=rnd()*7.5f;float bx=cx+sinf(ph)*cosf(th)*r,by=cy+cosf(ph)*r*.9f,bz=cx+sinf(ph)*sinf(th)*r,br=1.5f+rnd()*2.7f,sp=(1.2f+rnd()*4.6f);
  for(int z=1;z<N-1;z++)for(int y=1;y<N-1;y++)for(int x=1;x<N-1;x++){float q=hypotf(hypotf(x-bx,y-by),z-bz)/br;if(q<1.6f){float k=expf(-q*q*2);int i=I(x,y,z);d[i]+=k*2.3f;T[i]+=k*1.25f;float X=x-cx,Y=y-cy,Z=z-cx,L=sqrtf(X*X+Y*Y+Z*Z)+.5f;u[i]+=X/L*k*sp*1.9f+sinf(ph)*cosf(th)*k*sp;v[i]+=Y/L*k*sp*1.7f+cosf(ph)*k*sp;w[i]+=Z/L*k*sp*1.9f+sinf(ph)*sinf(th)*k*sp;}}}
 unsigned short*img=malloc(R*R*4*2);FILE*f=fopen(a[3],"wb");
 for(int n=0;n<fr;n++){
  int sub=n<10?2:3;float dt=n<10?.42f:.62f;
  for(int s=0;s<sub;s++){
   #pragma omp parallel for
   for(int z=1;z<N-1;z++)for(int y=1;y<N-1;y++)for(int x=1;x<N-1;x++){int i=I(x,y,z);v[i]+=dt*(.055f*T[i]+.004f*d[i]);ox[i]=.5f*((w[i+N]-w[i-N])-(v[i+N*N]-v[i-N*N]));oy[i]=.5f*((u[i+N*N]-u[i-N*N])-(w[i+1]-w[i-1]));oz[i]=.5f*((v[i+1]-v[i-1])-(u[i+N]-u[i-N]));om[i]=sqrtf(ox[i]*ox[i]+oy[i]*oy[i]+oz[i]*oz[i]);}
   #pragma omp parallel for
   for(int z=2;z<N-2;z++)for(int y=2;y<N-2;y++)for(int x=2;x<N-2;x++){int i=I(x,y,z);float a1=om[i+1]-om[i-1],b1=om[i+N]-om[i-N],c1=om[i+N*N]-om[i-N*N],L=1/(sqrtf(a1*a1+b1*b1+c1*c1)+1e-5f),e=dt*.62f;a1*=L;b1*=L;c1*=L;u[i]+=e*(b1*oz[i]-c1*oy[i]);v[i]+=e*(c1*ox[i]-a1*oz[i]);w[i]+=e*(a1*oy[i]-b1*ox[i]);}
   #pragma omp parallel for
   for(int z=1;z<N-1;z++)for(int y=1;y<N-1;y++)for(int x=1;x<N-1;x++){int i=I(x,y,z);dv[i]=.5f*(u[i+1]-u[i-1]+v[i+N]-v[i-N]+w[i+N*N]-w[i-N*N])-(n<9?T[i]*(n<4?.25f:.09f):0);}
   for(int k=0;k<38;k++){
    #pragma omp parallel for
    for(int z=1;z<N-1;z++)for(int y=1;y<N-1;y++)for(int x=1;x<N-1;x++){int i=I(x,y,z);p2[i]=(p[i+1]+p[i-1]+p[i+N]+p[i-N]+p[i+N*N]+p[i-N*N]-dv[i])/6;} F t=p;p=p2;p2=t;}
   #pragma omp parallel for
   for(int z=1;z<N-1;z++)for(int y=1;y<N-1;y++)for(int x=1;x<N-1;x++){int i=I(x,y,z);u[i]-=.5f*(p[i+1]-p[i-1]);v[i]-=.5f*(p[i+N]-p[i-N]);w[i]-=.5f*(p[i+N*N]-p[i-N*N]);u[i]*=.985f;v[i]*=.99f;w[i]*=.985f;}
   memcpy(u0,u,NN*4);memcpy(v0,v,NN*4);memcpy(w0,w,NN*4);memcpy(d0,d,NN*4);memcpy(T0,T,NN*4);adv(u,u0,dt);adv(v,v0,dt);adv(w,w0,dt);adv(d,d0,dt);adv(T,T0,dt);
   F*cs[]={&X0,&Y0,&Z0};for(int q=0;q<3;q++){memcpy(t0,*cs[q],NN*4);adv(*cs[q],t0,dt);}
   float cool=n<7?.985f:.95f;for(int i=0;i<NN;i++){T[i]*=cool;T[i]=T[i]>.006f?T[i]-.006f:0;d[i]*=.9965f;}
  }
  float fade=n>fr*.62f?1-(n-fr*.62f)/(fr*.38f):1;
  #pragma omp parallel for schedule(dynamic,4)
  for(int py=0;py<R;py++)for(int px=0;px<R;px++){
   float X=(px+.5f)/R*N,Y=(1-(py+.5f)/R)*N,tr=1,er=0,eg=0,eb=0,sl=0;
   for(float Z=2+.55f*h3(px,py,n+77);Z<N-2&&tr>.01f;Z+=.55f){float dd=smp(d,X,Y,Z);if(dd<.004f)continue;float ax=smp(X0,X,Y,Z),ay=smp(Y0,X,Y,Z),az=smp(Z0,X,Y,Z);float nz=fb(ax*.55f+sd,ay*.55f,az*.55f,4);dd*=cl((nz-.33f)*6.5f,0,2.6f);float tt=smp(T,X,Y,Z)*cl(.55f+nz*.95f,0,1.6f);
    float ab=1-expf(-dd*.55f*.55f);float sh=0;for(float q=1.5f;q<16;q+=2.6f)sh+=smp(d,X-q*.45f,Y+q*.8f,Z-q*.38f)*2.6f;sh=expf(-sh*.16f);
    sl+=tr*ab*(.22f+.95f*sh);float k=cl(tt*.80f,0,1.15f);float b=k*k*k*tr*(1-expf(-.55f*(.35f+dd)))*1.15f;er+=b;tr*=1-ab;}
   float A=(1-tr)*fade;unsigned short*o=img+(py*R+px)*4;float edge=cl((R*.5f-hypotf(px-R*.5f,py-R*.5f))/(R*.07f),0,1);A*=edge;
   o[0]=65535*cl(er*edge/1.6f,0,1);o[1]=65535*cl(eg*edge/3,0,1);o[2]=65535*cl((1-tr)>1e-3f?sl/(1-tr):0,0,1);o[3]=65535*A;}
  fwrite(img,2,R*R*4,f);}
 fclose(f);return 0;}
