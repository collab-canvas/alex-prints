// Small STL viewer: one WebGL canvas, moved to whichever preview is active
const view=(()=>{
  const cv=Object.assign(document.createElement('canvas'),{width:1280,height:960,className:'viewer'});
  const gl=cv.getContext('webgl'),cache=new Map();
  let cur,n=0,a=.6,b=.56,spin=true,lx,ly,frame,want;
  if(gl){
    const prog=gl.createProgram();
    for(const [type,src] of [[gl.VERTEX_SHADER,`attribute vec3 p,m;uniform float a,b;varying float l;
      vec3 turn(vec3 v){float c=cos(a),s=sin(a);v.xy=mat2(c,s,-s,c)*v.xy;return vec3(v.x,v.z*cos(b)+v.y*sin(b),v.y*cos(b)-v.z*sin(b));}
      void main(){vec3 q=turn(p);l=abs(dot(turn(m),normalize(vec3(.4,.6,-.7))));gl_Position=vec4(q.x*.75,q.y,q.z*.5,1);}`],
      [gl.FRAGMENT_SHADER,'precision mediump float;varying float l;void main(){gl_FragColor=vec4(vec3(.22+.6*l),1);}']]){
      const sh=gl.createShader(type);gl.shaderSource(sh,src);gl.compileShader(sh);gl.attachShader(prog,sh);
    }
    gl.linkProgram(prog);gl.useProgram(prog);gl.enable(gl.DEPTH_TEST);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    ['p','m'].forEach((k,i)=>{const at=gl.getAttribLocation(prog,k);gl.enableVertexAttribArray(at);gl.vertexAttribPointer(at,3,gl.FLOAT,false,24,i*12)});
    var angle=gl.getUniformLocation(prog,'a'),pitch=gl.getUniformLocation(prog,'b');
  }
  function parse(buf){
    const d=new DataView(buf),v=[],count=buf.byteLength>84?d.getUint32(80,true):0;
    if(count&&84+count*50===buf.byteLength){for(let t=0;t<count;t++)for(let j=0;j<9;j++)v.push(d.getFloat32(96+t*50+j*4,true));}
    else for(const x of new TextDecoder().decode(buf).matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g))v.push(+x[1],+x[2],+x[3]);
    if(v.length<9)throw Error('empty');
    const lo=[1/0,1/0,1/0],hi=[-1/0,-1/0,-1/0];
    v.forEach((x,i)=>{lo[i%3]=Math.min(lo[i%3],x);hi[i%3]=Math.max(hi[i%3],x)});
    const s=1.6/Math.hypot(...hi.map((x,i)=>x-lo[i])),out=new Float32Array(v.length*2);
    for(let t=0;t+8<v.length;t+=9){
      const P=[0,3,6].map(o=>[0,1,2].map(k=>(v[t+o+k]-(lo[k]+hi[k])/2)*s));
      const [u,w]=[P[1],P[2]].map(q=>q.map((x,k)=>x-P[0][k]));
      const c=[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]],len=Math.hypot(...c)||1;
      P.forEach((q,i)=>out.set([...q,...c.map(x=>x/len)],(t/3+i)*6));
    }
    out.dims=hi.map((x,i)=>+(x-lo[i]).toFixed(1));
    return out;
  }
  function draw(){
    if(!cv.isConnected)return;
    if(spin)a+=.008;gl.uniform1f(angle,a);gl.uniform1f(pitch,b);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.drawArrays(gl.TRIANGLES,0,n);
    frame=requestAnimationFrame(draw);
  }
  cv.onpointerdown=e=>{spin=false;lx=e.clientX;ly=e.clientY;cv.setPointerCapture(e.pointerId)};
  cv.onpointermove=e=>{if(!cv.hasPointerCapture(e.pointerId))return;a+=(e.clientX-lx)*.012;b+=(e.clientY-ly)*.012;lx=e.clientX;ly=e.clientY};
  const load=url=>{if(!cache.has(url))cache.set(url,fetch(url).then(r=>{if(!r.ok)throw Error();return r.arrayBuffer()}).then(parse));return cache.get(url)};
  // still picture of a model, for the backdrop
  async function snapshot(url){
    const data=await load(url);
    gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);gl.uniform1f(angle,.6);gl.uniform1f(pitch,.56);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.drawArrays(gl.TRIANGLES,0,data.length/6);
    const img=cv.toDataURL();
    if(cur)gl.bufferData(gl.ARRAY_BUFFER,cur,gl.STATIC_DRAW);
    return img;
  }
  const show=async(box,url)=>{
    const label=box.querySelector('span');
    if(!gl){label.textContent='3D preview not supported';return}
    want=url;cancelAnimationFrame(frame);cv.remove();label.innerHTML='<div class="layers small" role="img" aria-label="Loading"><i style="--n:0;--w:100%"></i><i style="--n:1;--w:82%"></i><i style="--n:2;--w:64%"></i><i style="--n:3;--w:46%"></i><i style="--n:4;--w:28%"></i></div>';
    try{
      const data=await load(url);
      if(want!==url)return;
      cur=data;gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);n=data.length/6;
      label.textContent='';spin=true;b=.56;box.append(cv);
      const info=box.parentNode.querySelector('.dims');if(info)info.textContent='Size: '+data.dims.join(' × ')+' mm (if the STL was saved in millimetres)';draw();
    }catch(e){cache.delete(url);label.textContent='Preview unavailable'}
  };
  show.snapshot=snapshot;return show;
})();
