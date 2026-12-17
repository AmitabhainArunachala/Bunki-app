/**
* @license
* Copyright 2010-2026 Three.js Authors
* SPDX-License-Identifier: MIT
*/
var e=1e3,t=1001,n=1002,r=1003,i=1006,a=1008,o=1009,s=1012,c=1014,l=1015,u=1016,d=1017,f=1018,p=1020,m=1023,h=1026,g=1027,_=1028,v=1029,y=1030,b=1031,x=1033,S=2300,C=2301,w=2302,T=2303,E=2400,D=2401,O=2402,k=`srgb`,A=`srgb-linear`,j=`linear`,M=`srgb`,N=7680,P=35044,ee=35048,te=2e3;function ne(e){for(let t=e.length-1;t>=0;--t)if(e[t]>=65535)return!0;return!1}function F(e){return ArrayBuffer.isView(e)&&!(e instanceof DataView)}function re(e){return document.createElementNS(`http://www.w3.org/1999/xhtml`,e)}function ie(){let e=re(`canvas`);return e.style.display=`block`,e}var ae={};function oe(...e){let t=`THREE.`+e.shift();console.log(t,...e)}function I(e){let t=e[0];if(typeof t==`string`&&t.startsWith(`TSL:`)){let t=e[1];t&&t.isStackTrace?e[0]+=` `+t.getLocation():e[1]=`Stack trace not available. Enable "THREE.Node.captureStackTrace" to capture stack traces.`}return e}function L(...e){e=I(e);let t=`THREE.`+e.shift();{let n=e[0];n&&n.isStackTrace?console.warn(n.getError(t)):console.warn(t,...e)}}function R(...e){e=I(e);let t=`THREE.`+e.shift();{let n=e[0];n&&n.isStackTrace?console.error(n.getError(t)):console.error(t,...e)}}function z(...e){let t=e.join(` `);t in ae||(ae[t]=!0,L(...e))}function se(e,t,n){return new Promise(function(r,i){function a(){switch(e.clientWaitSync(t,e.SYNC_FLUSH_COMMANDS_BIT,0)){case e.WAIT_FAILED:i();break;case e.TIMEOUT_EXPIRED:setTimeout(a,n);break;default:r()}}setTimeout(a,n)})}var ce={0:0,2:6,4:4,3:5,1:1,6:2,7:7,5:3},B=class{addEventListener(e,t){this._listeners===void 0&&(this._listeners={});let n=this._listeners;n[e]===void 0&&(n[e]=[]),n[e].indexOf(t)===-1&&n[e].push(t)}hasEventListener(e,t){let n=this._listeners;return n!==void 0&&n[e]!==void 0&&n[e].indexOf(t)!==-1}removeEventListener(e,t){let n=this._listeners;if(n===void 0)return;let r=n[e];if(r!==void 0){let e=r.indexOf(t);e!==-1&&r.splice(e,1)}}dispatchEvent(e){let t=this._listeners;if(t===void 0)return;let n=t[e.type];if(n!==void 0){e.target=this;let t=n.slice(0);for(let n=0,r=t.length;n<r;n++)t[n].call(this,e);e.target=null}}},le=`00.01.02.03.04.05.06.07.08.09.0a.0b.0c.0d.0e.0f.10.11.12.13.14.15.16.17.18.19.1a.1b.1c.1d.1e.1f.20.21.22.23.24.25.26.27.28.29.2a.2b.2c.2d.2e.2f.30.31.32.33.34.35.36.37.38.39.3a.3b.3c.3d.3e.3f.40.41.42.43.44.45.46.47.48.49.4a.4b.4c.4d.4e.4f.50.51.52.53.54.55.56.57.58.59.5a.5b.5c.5d.5e.5f.60.61.62.63.64.65.66.67.68.69.6a.6b.6c.6d.6e.6f.70.71.72.73.74.75.76.77.78.79.7a.7b.7c.7d.7e.7f.80.81.82.83.84.85.86.87.88.89.8a.8b.8c.8d.8e.8f.90.91.92.93.94.95.96.97.98.99.9a.9b.9c.9d.9e.9f.a0.a1.a2.a3.a4.a5.a6.a7.a8.a9.aa.ab.ac.ad.ae.af.b0.b1.b2.b3.b4.b5.b6.b7.b8.b9.ba.bb.bc.bd.be.bf.c0.c1.c2.c3.c4.c5.c6.c7.c8.c9.ca.cb.cc.cd.ce.cf.d0.d1.d2.d3.d4.d5.d6.d7.d8.d9.da.db.dc.dd.de.df.e0.e1.e2.e3.e4.e5.e6.e7.e8.e9.ea.eb.ec.ed.ee.ef.f0.f1.f2.f3.f4.f5.f6.f7.f8.f9.fa.fb.fc.fd.fe.ff`.split(`.`),ue=1234567,de=Math.PI/180,fe=180/Math.PI;function pe(){let e=Math.random()*0xffffffff|0,t=Math.random()*0xffffffff|0,n=Math.random()*0xffffffff|0,r=Math.random()*0xffffffff|0;return(le[e&255]+le[e>>8&255]+le[e>>16&255]+le[e>>24&255]+`-`+le[t&255]+le[t>>8&255]+`-`+le[t>>16&15|64]+le[t>>24&255]+`-`+le[n&63|128]+le[n>>8&255]+`-`+le[n>>16&255]+le[n>>24&255]+le[r&255]+le[r>>8&255]+le[r>>16&255]+le[r>>24&255]).toLowerCase()}function V(e,t,n){return Math.max(t,Math.min(n,e))}function me(e,t){return(e%t+t)%t}function he(e,t,n,r,i){return r+(e-t)*(i-r)/(n-t)}function ge(e,t,n){return e===t?0:(n-e)/(t-e)}function _e(e,t,n){return(1-n)*e+n*t}function ve(e,t,n,r){return _e(e,t,1-Math.exp(-n*r))}function ye(e,t=1){return t-Math.abs(me(e,t*2)-t)}function be(e,t,n){return e<=t?0:e>=n?1:(e=(e-t)/(n-t),e*e*(3-2*e))}function xe(e,t,n){return e<=t?0:e>=n?1:(e=(e-t)/(n-t),e*e*e*(e*(e*6-15)+10))}function Se(e,t){return e+Math.floor(Math.random()*(t-e+1))}function Ce(e,t){return e+Math.random()*(t-e)}function we(e){return e*(.5-Math.random())}function Te(e){e!==void 0&&(ue=e);let t=ue+=0x6d2b79f5;return t=Math.imul(t^t>>>15,t|1),t^=t+Math.imul(t^t>>>7,t|61),((t^t>>>14)>>>0)/4294967296}function Ee(e){return e*de}function De(e){return e*fe}function Oe(e){return e>0&&Number.isInteger(e)&&2**Math.round(Math.log2(e))===e}function ke(e){return 2**Math.ceil(Math.log(e)/Math.LN2)}function Ae(e){return 2**Math.floor(Math.log(e)/Math.LN2)}function je(e,t,n,r,i){let a=Math.cos,o=Math.sin,s=a(n/2),c=o(n/2),l=a((t+r)/2),u=o((t+r)/2),d=a((t-r)/2),f=o((t-r)/2),p=a((r-t)/2),m=o((r-t)/2);switch(i){case`XYX`:e.set(s*u,c*d,c*f,s*l);break;case`YZY`:e.set(c*f,s*u,c*d,s*l);break;case`ZXZ`:e.set(c*d,c*f,s*u,s*l);break;case`XZX`:e.set(s*u,c*m,c*p,s*l);break;case`YXY`:e.set(c*p,s*u,c*m,s*l);break;case`ZYZ`:e.set(c*m,c*p,s*u,s*l);break;default:L(`MathUtils: .setQuaternionFromProperEuler() encountered an unknown order: `+i)}}function Me(e){switch(e.constructor){case Uint32Array:return 0xffffffff;case Uint16Array:return 65535;case Uint8Array:case Uint8ClampedArray:return 255;case Int32Array:return 0x7fffffff;case Int16Array:return 32767;case Int8Array:return 127;default:return}}function Ne(e,t){if(t.constructor===Float32Array)return e;let n=Me(t);if(n===void 0)throw Error(`THREE.MathUtils: Invalid component type.`);return Math.max(e/n,-1)}function Pe(e,t){if(t.constructor===Float32Array)return e;let n=Me(t);if(n===void 0)throw Error(`THREE.MathUtils: Invalid component type.`);return Math.round(e*n)}var H={DEG2RAD:de,RAD2DEG:fe,generateUUID:pe,clamp:V,euclideanModulo:me,mapLinear:he,inverseLerp:ge,lerp:_e,damp:ve,pingpong:ye,smoothstep:be,smootherstep:xe,randInt:Se,randFloat:Ce,randFloatSpread:we,seededRandom:Te,degToRad:Ee,radToDeg:De,isPowerOfTwo:Oe,ceilPowerOfTwo:ke,floorPowerOfTwo:Ae,setQuaternionFromProperEuler:je,normalize:Pe,denormalize:Ne},U=class{static{this.prototype.isVector2=!0}constructor(e=0,t=0){this.x=e,this.y=t}get width(){return this.x}set width(e){this.x=e}get height(){return this.y}set height(e){this.y=e}set(e,t){return this.x=e,this.y=t,this}setScalar(e){return this.x=e,this.y=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;default:throw Error(`THREE.Vector2: index is out of range: `+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;default:throw Error(`THREE.Vector2: index is out of range: `+e)}}clone(){return new this.constructor(this.x,this.y)}copy(e){return this.x=e.x,this.y=e.y,this}add(e){return this.x+=e.x,this.y+=e.y,this}addScalar(e){return this.x+=e,this.y+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this}subScalar(e){return this.x-=e,this.y-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this}multiply(e){return this.x*=e.x,this.y*=e.y,this}multiplyScalar(e){return this.x*=e,this.y*=e,this}divide(e){return this.x/=e.x,this.y/=e.y,this}divideScalar(e){return this.multiplyScalar(1/e)}applyMatrix3(e){let t=this.x,n=this.y,r=e.elements;return this.x=r[0]*t+r[3]*n+r[6],this.y=r[1]*t+r[4]*n+r[7],this}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this}clamp(e,t){return this.x=V(this.x,e.x,t.x),this.y=V(this.y,e.y,t.y),this}clampScalar(e,t){return this.x=V(this.x,e,t),this.y=V(this.y,e,t),this}clampLength(e,t){let n=this.length();return this.divideScalar(n||1).multiplyScalar(V(n,e,t))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this}negate(){return this.x=-this.x,this.y=-this.y,this}dot(e){return this.x*e.x+this.y*e.y}cross(e){return this.x*e.y-this.y*e.x}lengthSq(){return this.x*this.x+this.y*this.y}length(){return Math.sqrt(this.x*this.x+this.y*this.y)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)}normalize(){return this.divideScalar(this.length()||1)}angle(){return Math.atan2(-this.y,-this.x)+Math.PI}angleTo(e){let t=Math.sqrt(this.lengthSq()*e.lengthSq());if(t===0)return Math.PI/2;let n=this.dot(e)/t;return Math.acos(V(n,-1,1))}distanceTo(e){return Math.sqrt(this.distanceToSquared(e))}distanceToSquared(e){let t=this.x-e.x,n=this.y-e.y;return t*t+n*n}manhattanDistanceTo(e){return Math.abs(this.x-e.x)+Math.abs(this.y-e.y)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this}lerpVectors(e,t,n){return this.x=e.x+(t.x-e.x)*n,this.y=e.y+(t.y-e.y)*n,this}equals(e){return e.x===this.x&&e.y===this.y}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this}rotateAround(e,t){let n=Math.cos(t),r=Math.sin(t),i=this.x-e.x,a=this.y-e.y;return this.x=i*n-a*r+e.x,this.y=i*r+a*n+e.y,this}random(){return this.x=Math.random(),this.y=Math.random(),this}*[Symbol.iterator](){yield this.x,yield this.y}},Fe=class{constructor(e=0,t=0,n=0,r=1){this.isQuaternion=!0,this._x=e,this._y=t,this._z=n,this._w=r}static slerpFlat(e,t,n,r,i,a,o){let s=n[r+0],c=n[r+1],l=n[r+2],u=n[r+3],d=i[a+0],f=i[a+1],p=i[a+2],m=i[a+3];if(u!==m||s!==d||c!==f||l!==p){let e=s*d+c*f+l*p+u*m;e<0&&(d=-d,f=-f,p=-p,m=-m,e=-e);let t=1-o;if(e<.9995){let n=Math.acos(e),r=Math.sin(n);t=Math.sin(t*n)/r,o=Math.sin(o*n)/r,s=s*t+d*o,c=c*t+f*o,l=l*t+p*o,u=u*t+m*o}else{s=s*t+d*o,c=c*t+f*o,l=l*t+p*o,u=u*t+m*o;let e=1/Math.sqrt(s*s+c*c+l*l+u*u);s*=e,c*=e,l*=e,u*=e}}e[t]=s,e[t+1]=c,e[t+2]=l,e[t+3]=u}static multiplyQuaternionsFlat(e,t,n,r,i,a){let o=n[r],s=n[r+1],c=n[r+2],l=n[r+3],u=i[a],d=i[a+1],f=i[a+2],p=i[a+3];return e[t]=o*p+l*u+s*f-c*d,e[t+1]=s*p+l*d+c*u-o*f,e[t+2]=c*p+l*f+o*d-s*u,e[t+3]=l*p-o*u-s*d-c*f,e}get x(){return this._x}set x(e){this._x=e,this._onChangeCallback()}get y(){return this._y}set y(e){this._y=e,this._onChangeCallback()}get z(){return this._z}set z(e){this._z=e,this._onChangeCallback()}get w(){return this._w}set w(e){this._w=e,this._onChangeCallback()}set(e,t,n,r){return this._x=e,this._y=t,this._z=n,this._w=r,this._onChangeCallback(),this}clone(){return new this.constructor(this._x,this._y,this._z,this._w)}copy(e){return this._x=e.x,this._y=e.y,this._z=e.z,this._w=e.w,this._onChangeCallback(),this}setFromEuler(e,t=!0){let n=e._x,r=e._y,i=e._z,a=e._order,o=Math.cos,s=Math.sin,c=o(n/2),l=o(r/2),u=o(i/2),d=s(n/2),f=s(r/2),p=s(i/2);switch(a){case`XYZ`:this._x=d*l*u+c*f*p,this._y=c*f*u-d*l*p,this._z=c*l*p+d*f*u,this._w=c*l*u-d*f*p;break;case`YXZ`:this._x=d*l*u+c*f*p,this._y=c*f*u-d*l*p,this._z=c*l*p-d*f*u,this._w=c*l*u+d*f*p;break;case`ZXY`:this._x=d*l*u-c*f*p,this._y=c*f*u+d*l*p,this._z=c*l*p+d*f*u,this._w=c*l*u-d*f*p;break;case`ZYX`:this._x=d*l*u-c*f*p,this._y=c*f*u+d*l*p,this._z=c*l*p-d*f*u,this._w=c*l*u+d*f*p;break;case`YZX`:this._x=d*l*u+c*f*p,this._y=c*f*u+d*l*p,this._z=c*l*p-d*f*u,this._w=c*l*u-d*f*p;break;case`XZY`:this._x=d*l*u-c*f*p,this._y=c*f*u-d*l*p,this._z=c*l*p+d*f*u,this._w=c*l*u+d*f*p;break;default:L(`Quaternion: .setFromEuler() encountered an unknown order: `+a)}return t===!0&&this._onChangeCallback(),this}setFromAxisAngle(e,t){let n=t/2,r=Math.sin(n);return this._x=e.x*r,this._y=e.y*r,this._z=e.z*r,this._w=Math.cos(n),this._onChangeCallback(),this}setFromRotationMatrix(e){let t=e.elements,n=t[0],r=t[4],i=t[8],a=t[1],o=t[5],s=t[9],c=t[2],l=t[6],u=t[10],d=n+o+u;if(d>0){let e=.5/Math.sqrt(d+1);this._w=.25/e,this._x=(l-s)*e,this._y=(i-c)*e,this._z=(a-r)*e}else if(n>o&&n>u){let e=2*Math.sqrt(1+n-o-u);this._w=(l-s)/e,this._x=.25*e,this._y=(r+a)/e,this._z=(i+c)/e}else if(o>u){let e=2*Math.sqrt(1+o-n-u);this._w=(i-c)/e,this._x=(r+a)/e,this._y=.25*e,this._z=(s+l)/e}else{let e=2*Math.sqrt(1+u-n-o);this._w=(a-r)/e,this._x=(i+c)/e,this._y=(s+l)/e,this._z=.25*e}return this._onChangeCallback(),this}setFromUnitVectors(e,t){let n=e.dot(t)+1;return n<1e-8?(n=0,Math.abs(e.x)>Math.abs(e.z)?(this._x=-e.y,this._y=e.x,this._z=0,this._w=n):(this._x=0,this._y=-e.z,this._z=e.y,this._w=n)):(this._x=e.y*t.z-e.z*t.y,this._y=e.z*t.x-e.x*t.z,this._z=e.x*t.y-e.y*t.x,this._w=n),this.normalize()}angleTo(e){return 2*Math.acos(Math.abs(V(this.dot(e),-1,1)))}rotateTowards(e,t){let n=this.angleTo(e);if(n===0)return this;let r=Math.min(1,t/n);return this.slerp(e,r),this}identity(){return this.set(0,0,0,1)}invert(){return this.conjugate()}conjugate(){return this._x*=-1,this._y*=-1,this._z*=-1,this._onChangeCallback(),this}dot(e){return this._x*e._x+this._y*e._y+this._z*e._z+this._w*e._w}lengthSq(){return this._x*this._x+this._y*this._y+this._z*this._z+this._w*this._w}length(){return Math.sqrt(this._x*this._x+this._y*this._y+this._z*this._z+this._w*this._w)}normalize(){let e=this.length();return e===0?(this._x=0,this._y=0,this._z=0,this._w=1):(e=1/e,this._x*=e,this._y*=e,this._z*=e,this._w*=e),this._onChangeCallback(),this}multiply(e){return this.multiplyQuaternions(this,e)}premultiply(e){return this.multiplyQuaternions(e,this)}multiplyQuaternions(e,t){let n=e._x,r=e._y,i=e._z,a=e._w,o=t._x,s=t._y,c=t._z,l=t._w;return this._x=n*l+a*o+r*c-i*s,this._y=r*l+a*s+i*o-n*c,this._z=i*l+a*c+n*s-r*o,this._w=a*l-n*o-r*s-i*c,this._onChangeCallback(),this}slerp(e,t){let n=e._x,r=e._y,i=e._z,a=e._w,o=this.dot(e);o<0&&(n=-n,r=-r,i=-i,a=-a,o=-o);let s=1-t;if(o<.9995){let e=Math.acos(o),c=Math.sin(e);s=Math.sin(s*e)/c,t=Math.sin(t*e)/c,this._x=this._x*s+n*t,this._y=this._y*s+r*t,this._z=this._z*s+i*t,this._w=this._w*s+a*t,this._onChangeCallback()}else this._x=this._x*s+n*t,this._y=this._y*s+r*t,this._z=this._z*s+i*t,this._w=this._w*s+a*t,this.normalize();return this}slerpQuaternions(e,t,n){return this.copy(e).slerp(t,n)}random(){let e=2*Math.PI*Math.random(),t=2*Math.PI*Math.random(),n=Math.random(),r=Math.sqrt(1-n),i=Math.sqrt(n);return this.set(r*Math.sin(e),r*Math.cos(e),i*Math.sin(t),i*Math.cos(t))}equals(e){return e._x===this._x&&e._y===this._y&&e._z===this._z&&e._w===this._w}fromArray(e,t=0){return this._x=e[t],this._y=e[t+1],this._z=e[t+2],this._w=e[t+3],this._onChangeCallback(),this}toArray(e=[],t=0){return e[t]=this._x,e[t+1]=this._y,e[t+2]=this._z,e[t+3]=this._w,e}fromBufferAttribute(e,t){return this._x=e.getX(t),this._y=e.getY(t),this._z=e.getZ(t),this._w=e.getW(t),this._onChangeCallback(),this}toJSON(){return this.toArray()}_onChange(e){return this._onChangeCallback=e,this}_onChangeCallback(){}*[Symbol.iterator](){yield this._x,yield this._y,yield this._z,yield this._w}},W=class{static{this.prototype.isVector3=!0}constructor(e=0,t=0,n=0){this.x=e,this.y=t,this.z=n}set(e,t,n){return n===void 0&&(n=this.z),this.x=e,this.y=t,this.z=n,this}setScalar(e){return this.x=e,this.y=e,this.z=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setZ(e){return this.z=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;case 2:this.z=t;break;default:throw Error(`THREE.Vector3: index is out of range: `+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;case 2:return this.z;default:throw Error(`THREE.Vector3: index is out of range: `+e)}}clone(){return new this.constructor(this.x,this.y,this.z)}copy(e){return this.x=e.x,this.y=e.y,this.z=e.z,this}add(e){return this.x+=e.x,this.y+=e.y,this.z+=e.z,this}addScalar(e){return this.x+=e,this.y+=e,this.z+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this.z=e.z+t.z,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this.z+=e.z*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this.z-=e.z,this}subScalar(e){return this.x-=e,this.y-=e,this.z-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this.z=e.z-t.z,this}multiply(e){return this.x*=e.x,this.y*=e.y,this.z*=e.z,this}multiplyScalar(e){return this.x*=e,this.y*=e,this.z*=e,this}multiplyVectors(e,t){return this.x=e.x*t.x,this.y=e.y*t.y,this.z=e.z*t.z,this}applyEuler(e){return this.applyQuaternion(Le.setFromEuler(e))}applyAxisAngle(e,t){return this.applyQuaternion(Le.setFromAxisAngle(e,t))}applyMatrix3(e){let t=this.x,n=this.y,r=this.z,i=e.elements;return this.x=i[0]*t+i[3]*n+i[6]*r,this.y=i[1]*t+i[4]*n+i[7]*r,this.z=i[2]*t+i[5]*n+i[8]*r,this}applyNormalMatrix(e){return this.applyMatrix3(e).normalize()}applyMatrix4(e){let t=this.x,n=this.y,r=this.z,i=e.elements,a=1/(i[3]*t+i[7]*n+i[11]*r+i[15]);return this.x=(i[0]*t+i[4]*n+i[8]*r+i[12])*a,this.y=(i[1]*t+i[5]*n+i[9]*r+i[13])*a,this.z=(i[2]*t+i[6]*n+i[10]*r+i[14])*a,this}applyQuaternion(e){let t=this.x,n=this.y,r=this.z,i=e.x,a=e.y,o=e.z,s=e.w,c=2*(a*r-o*n),l=2*(o*t-i*r),u=2*(i*n-a*t);return this.x=t+s*c+a*u-o*l,this.y=n+s*l+o*c-i*u,this.z=r+s*u+i*l-a*c,this}project(e){return this.applyMatrix4(e.matrixWorldInverse).applyMatrix4(e.projectionMatrix)}unproject(e){return this.applyMatrix4(e.projectionMatrixInverse).applyMatrix4(e.matrixWorld)}transformDirection(e){let t=this.x,n=this.y,r=this.z,i=e.elements;return this.x=i[0]*t+i[4]*n+i[8]*r,this.y=i[1]*t+i[5]*n+i[9]*r,this.z=i[2]*t+i[6]*n+i[10]*r,this.normalize()}divide(e){return this.x/=e.x,this.y/=e.y,this.z/=e.z,this}divideScalar(e){return this.multiplyScalar(1/e)}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this.z=Math.min(this.z,e.z),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this.z=Math.max(this.z,e.z),this}clamp(e,t){return this.x=V(this.x,e.x,t.x),this.y=V(this.y,e.y,t.y),this.z=V(this.z,e.z,t.z),this}clampScalar(e,t){return this.x=V(this.x,e,t),this.y=V(this.y,e,t),this.z=V(this.z,e,t),this}clampLength(e,t){let n=this.length();return this.divideScalar(n||1).multiplyScalar(V(n,e,t))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this.z=Math.floor(this.z),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this.z=Math.ceil(this.z),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this.z=Math.round(this.z),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this.z=Math.trunc(this.z),this}negate(){return this.x=-this.x,this.y=-this.y,this.z=-this.z,this}dot(e){return this.x*e.x+this.y*e.y+this.z*e.z}lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z}length(){return Math.sqrt(this.x*this.x+this.y*this.y+this.z*this.z)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)+Math.abs(this.z)}normalize(){return this.divideScalar(this.length()||1)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this.z+=(e.z-this.z)*t,this}lerpVectors(e,t,n){return this.x=e.x+(t.x-e.x)*n,this.y=e.y+(t.y-e.y)*n,this.z=e.z+(t.z-e.z)*n,this}cross(e){return this.crossVectors(this,e)}crossVectors(e,t){let n=e.x,r=e.y,i=e.z,a=t.x,o=t.y,s=t.z;return this.x=r*s-i*o,this.y=i*a-n*s,this.z=n*o-r*a,this}projectOnVector(e){let t=e.lengthSq();if(t===0)return this.set(0,0,0);let n=e.dot(this)/t;return this.copy(e).multiplyScalar(n)}projectOnPlane(e){return Ie.copy(this).projectOnVector(e),this.sub(Ie)}reflect(e){return this.sub(Ie.copy(e).multiplyScalar(2*this.dot(e)))}angleTo(e){let t=Math.sqrt(this.lengthSq()*e.lengthSq());if(t===0)return Math.PI/2;let n=this.dot(e)/t;return Math.acos(V(n,-1,1))}distanceTo(e){return Math.sqrt(this.distanceToSquared(e))}distanceToSquared(e){let t=this.x-e.x,n=this.y-e.y,r=this.z-e.z;return t*t+n*n+r*r}manhattanDistanceTo(e){return Math.abs(this.x-e.x)+Math.abs(this.y-e.y)+Math.abs(this.z-e.z)}setFromSpherical(e){return this.setFromSphericalCoords(e.radius,e.phi,e.theta)}setFromSphericalCoords(e,t,n){let r=Math.sin(t)*e;return this.x=r*Math.sin(n),this.y=Math.cos(t)*e,this.z=r*Math.cos(n),this}setFromCylindrical(e){return this.setFromCylindricalCoords(e.radius,e.theta,e.y)}setFromCylindricalCoords(e,t,n){return this.x=e*Math.sin(t),this.y=n,this.z=e*Math.cos(t),this}setFromMatrixPosition(e){let t=e.elements;return this.x=t[12],this.y=t[13],this.z=t[14],this}setFromMatrixScale(e){let t=this.setFromMatrixColumn(e,0).length(),n=this.setFromMatrixColumn(e,1).length(),r=this.setFromMatrixColumn(e,2).length();return this.x=t,this.y=n,this.z=r,this}setFromMatrixColumn(e,t){return this.fromArray(e.elements,t*4)}setFromMatrix3Column(e,t){return this.fromArray(e.elements,t*3)}setFromEuler(e){return this.x=e._x,this.y=e._y,this.z=e._z,this}setFromColor(e){return this.x=e.r,this.y=e.g,this.z=e.b,this}equals(e){return e.x===this.x&&e.y===this.y&&e.z===this.z}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this.z=e[t+2],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e[t+2]=this.z,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this.z=e.getZ(t),this}random(){return this.x=Math.random(),this.y=Math.random(),this.z=Math.random(),this}randomDirection(){let e=Math.random()*Math.PI*2,t=Math.random()*2-1,n=Math.sqrt(1-t*t);return this.x=n*Math.cos(e),this.y=t,this.z=n*Math.sin(e),this}*[Symbol.iterator](){yield this.x,yield this.y,yield this.z}},Ie=new W,Le=new Fe,Re=class{static{this.prototype.isMatrix3=!0}constructor(e,t,n,r,i,a,o,s,c){this.elements=[1,0,0,0,1,0,0,0,1],e!==void 0&&this.set(e,t,n,r,i,a,o,s,c)}set(e,t,n,r,i,a,o,s,c){let l=this.elements;return l[0]=e,l[1]=r,l[2]=o,l[3]=t,l[4]=i,l[5]=s,l[6]=n,l[7]=a,l[8]=c,this}identity(){return this.set(1,0,0,0,1,0,0,0,1),this}copy(e){let t=this.elements,n=e.elements;return t[0]=n[0],t[1]=n[1],t[2]=n[2],t[3]=n[3],t[4]=n[4],t[5]=n[5],t[6]=n[6],t[7]=n[7],t[8]=n[8],this}extractBasis(e,t,n){return e.setFromMatrix3Column(this,0),t.setFromMatrix3Column(this,1),n.setFromMatrix3Column(this,2),this}setFromMatrix4(e){let t=e.elements;return this.set(t[0],t[4],t[8],t[1],t[5],t[9],t[2],t[6],t[10]),this}multiply(e){return this.multiplyMatrices(this,e)}premultiply(e){return this.multiplyMatrices(e,this)}multiplyMatrices(e,t){let n=e.elements,r=t.elements,i=this.elements,a=n[0],o=n[3],s=n[6],c=n[1],l=n[4],u=n[7],d=n[2],f=n[5],p=n[8],m=r[0],h=r[3],g=r[6],_=r[1],v=r[4],y=r[7],b=r[2],x=r[5],S=r[8];return i[0]=a*m+o*_+s*b,i[3]=a*h+o*v+s*x,i[6]=a*g+o*y+s*S,i[1]=c*m+l*_+u*b,i[4]=c*h+l*v+u*x,i[7]=c*g+l*y+u*S,i[2]=d*m+f*_+p*b,i[5]=d*h+f*v+p*x,i[8]=d*g+f*y+p*S,this}multiplyScalar(e){let t=this.elements;return t[0]*=e,t[3]*=e,t[6]*=e,t[1]*=e,t[4]*=e,t[7]*=e,t[2]*=e,t[5]*=e,t[8]*=e,this}determinant(){let e=this.elements,t=e[0],n=e[1],r=e[2],i=e[3],a=e[4],o=e[5],s=e[6],c=e[7],l=e[8];return t*a*l-t*o*c-n*i*l+n*o*s+r*i*c-r*a*s}invert(){let e=this.elements,t=e[0],n=e[1],r=e[2],i=e[3],a=e[4],o=e[5],s=e[6],c=e[7],l=e[8],u=l*a-o*c,d=o*s-l*i,f=c*i-a*s,p=t*u+n*d+r*f;if(p===0)return this.set(0,0,0,0,0,0,0,0,0);let m=1/p;return e[0]=u*m,e[1]=(r*c-l*n)*m,e[2]=(o*n-r*a)*m,e[3]=d*m,e[4]=(l*t-r*s)*m,e[5]=(r*i-o*t)*m,e[6]=f*m,e[7]=(n*s-c*t)*m,e[8]=(a*t-n*i)*m,this}transpose(){let e,t=this.elements;return e=t[1],t[1]=t[3],t[3]=e,e=t[2],t[2]=t[6],t[6]=e,e=t[5],t[5]=t[7],t[7]=e,this}getNormalMatrix(e){return this.setFromMatrix4(e).invert().transpose()}transposeIntoArray(e){let t=this.elements;return e[0]=t[0],e[1]=t[3],e[2]=t[6],e[3]=t[1],e[4]=t[4],e[5]=t[7],e[6]=t[2],e[7]=t[5],e[8]=t[8],this}setUvTransform(e,t,n,r,i,a,o){let s=Math.cos(i),c=Math.sin(i);return this.set(n*s,n*c,-n*(s*a+c*o)+a+e,-r*c,r*s,-r*(-c*a+s*o)+o+t,0,0,1),this}scale(e,t){return z(`Matrix3: .scale() is deprecated. Use .makeScale() instead.`),this.premultiply(ze.makeScale(e,t)),this}rotate(e){return z(`Matrix3: .rotate() is deprecated. Use .makeRotation() instead.`),this.premultiply(ze.makeRotation(-e)),this}translate(e,t){return z(`Matrix3: .translate() is deprecated. Use .makeTranslation() instead.`),this.premultiply(ze.makeTranslation(e,t)),this}makeTranslation(e,t){return e.isVector2?this.set(1,0,e.x,0,1,e.y,0,0,1):this.set(1,0,e,0,1,t,0,0,1),this}makeRotation(e){let t=Math.cos(e),n=Math.sin(e);return this.set(t,-n,0,n,t,0,0,0,1),this}makeScale(e,t){return this.set(e,0,0,0,t,0,0,0,1),this}equals(e){let t=this.elements,n=e.elements;for(let e=0;e<9;e++)if(t[e]!==n[e])return!1;return!0}fromArray(e,t=0){for(let n=0;n<9;n++)this.elements[n]=e[n+t];return this}toArray(e=[],t=0){let n=this.elements;return e[t]=n[0],e[t+1]=n[1],e[t+2]=n[2],e[t+3]=n[3],e[t+4]=n[4],e[t+5]=n[5],e[t+6]=n[6],e[t+7]=n[7],e[t+8]=n[8],e}clone(){return new this.constructor().fromArray(this.elements)}},ze=new Re,G=new Re().set(.4123908,.3575843,.1804808,.212639,.7151687,.0721923,.0193308,.1191948,.9505322),Be=new Re().set(3.2409699,-1.5373832,-.4986108,-.9692436,1.8759675,.0415551,.0556301,-.203977,1.0569715);function Ve(){let e={enabled:!0,workingColorSpace:A,spaces:{},convert:function(e,t,n){return this.enabled===!1||t===n||!t||!n||(this.spaces[t].transfer===`srgb`&&(e.r=Ue(e.r),e.g=Ue(e.g),e.b=Ue(e.b)),this.spaces[t].primaries!==this.spaces[n].primaries&&(e.applyMatrix3(this.spaces[t].toXYZ),e.applyMatrix3(this.spaces[n].fromXYZ)),this.spaces[n].transfer===`srgb`&&(e.r=We(e.r),e.g=We(e.g),e.b=We(e.b))),e},workingToColorSpace:function(e,t){return this.convert(e,this.workingColorSpace,t)},colorSpaceToWorking:function(e,t){return this.convert(e,t,this.workingColorSpace)},getPrimaries:function(e){return this.spaces[e].primaries},getTransfer:function(e){return e===``?j:this.spaces[e].transfer},getToneMappingMode:function(e){return this.spaces[e].outputColorSpaceConfig.toneMappingMode||`standard`},getLuminanceCoefficients:function(e,t=this.workingColorSpace){return e.fromArray(this.spaces[t].luminanceCoefficients)},define:function(e){Object.assign(this.spaces,e)},_getMatrix:function(e,t,n){return e.copy(this.spaces[n].fromXYZ).multiply(this.spaces[t].toXYZ)},_getDrawingBufferColorSpace:function(e){return this.spaces[e].outputColorSpaceConfig.drawingBufferColorSpace},_getUnpackColorSpace:function(e=this.workingColorSpace){return this.spaces[e].workingColorSpaceConfig.unpackColorSpace}},t=[.64,.33,.3,.6,.15,.06],n=[.2126,.7152,.0722],r=[.3127,.329];return e.define({[A]:{primaries:t,whitePoint:r,transfer:j,toXYZ:G,fromXYZ:Be,luminanceCoefficients:n,workingColorSpaceConfig:{unpackColorSpace:k},outputColorSpaceConfig:{drawingBufferColorSpace:k}},[k]:{primaries:t,whitePoint:r,transfer:M,toXYZ:G,fromXYZ:Be,luminanceCoefficients:n,outputColorSpaceConfig:{drawingBufferColorSpace:k}}}),e}var He=Ve();function Ue(e){return e<.04045?e*.0773993808:(e*.9478672986+.0521327014)**2.4}function We(e){return e<.0031308?e*12.92:1.055*e**.41666-.055}var Ge,K=class{static getDataURL(e,t=`image/png`){if(/^data:/i.test(e.src)||typeof HTMLCanvasElement>`u`)return e.src;let n;if(e instanceof HTMLCanvasElement)n=e;else{Ge===void 0&&(Ge=re(`canvas`)),Ge.width=e.width,Ge.height=e.height;let t=Ge.getContext(`2d`);e instanceof ImageData?t.putImageData(e,0,0):t.drawImage(e,0,0,e.width,e.height),n=Ge}return n.toDataURL(t)}static sRGBToLinear(e){if(typeof HTMLImageElement<`u`&&e instanceof HTMLImageElement||typeof HTMLCanvasElement<`u`&&e instanceof HTMLCanvasElement||typeof ImageBitmap<`u`&&e instanceof ImageBitmap){let t=re(`canvas`);t.width=e.width,t.height=e.height;let n=t.getContext(`2d`);n.drawImage(e,0,0,e.width,e.height);let r=n.getImageData(0,0,e.width,e.height),i=r.data;for(let e=0;e<i.length;e++)i[e]=Ue(i[e]/255)*255;return n.putImageData(r,0,0),t}if(e.data){let t=e.data.slice(0);for(let e=0;e<t.length;e++)t instanceof Uint8Array||t instanceof Uint8ClampedArray?t[e]=Math.floor(Ue(t[e]/255)*255):t[e]=Ue(t[e]);return{data:t,width:e.width,height:e.height}}return L(`ImageUtils.sRGBToLinear(): Unsupported image type. No color space conversion applied.`),e}},Ke=0,qe=class{constructor(e=null){this.isTextureSource=!0,Object.defineProperty(this,"id",{value:Ke++}),this.uuid=pe(),this.data=e,this.dataReady=!0,this.version=0}getSize(e){let t=this.data;return typeof HTMLVideoElement<`u`&&t instanceof HTMLVideoElement?e.set(t.videoWidth,t.videoHeight,0):typeof VideoFrame<`u`&&t instanceof VideoFrame?e.set(t.displayWidth,t.displayHeight,0):t===null?e.set(0,0,0):e.set(t.width||0,t.height||0,t.depth||0),e}set needsUpdate(e){e===!0&&this.version++}toJSON(e){let t=e===void 0||typeof e==`string`;if(!t&&e.images[this.uuid]!==void 0)return e.images[this.uuid];let n={uuid:this.uuid,url:``},r=this.data;if(r!==null){let e;if(Array.isArray(r)){e=[];for(let t=0,n=r.length;t<n;t++)r[t].isDataTexture?e.push(Je(r[t].image)):e.push(Je(r[t]))}else e=Je(r);n.url=e}return t||(e.images[this.uuid]=n),n}};function Je(e){return typeof HTMLImageElement<`u`&&e instanceof HTMLImageElement||typeof HTMLCanvasElement<`u`&&e instanceof HTMLCanvasElement||typeof ImageBitmap<`u`&&e instanceof ImageBitmap?K.getDataURL(e):e.data?{data:Array.from(e.data),width:e.width,height:e.height,type:e.data.constructor.name}:(L(`Texture: Unable to serialize Texture.`),{})}var Ye=0,Xe=new W,Ze=class r extends B{constructor(e=r.DEFAULT_IMAGE,n=r.DEFAULT_MAPPING,s=t,c=t,l=i,u=a,d=m,f=o,p=r.DEFAULT_ANISOTROPY,h=``){super(),this.isTexture=!0,Object.defineProperty(this,"id",{value:Ye++}),this.uuid=pe(),this.name=``,this.source=new qe(e),this.mipmaps=[],this.mapping=n,this.channel=0,this.wrapS=s,this.wrapT=c,this.magFilter=l,this.minFilter=u,this.anisotropy=p,this.format=d,this.internalFormat=null,this.type=f,this.offset=new U(0,0),this.repeat=new U(1,1),this.center=new U(0,0),this.rotation=0,this.matrixAutoUpdate=!0,this.matrix=new Re,this.generateMipmaps=!0,this.mipmapsAutoUpdate=!0,this.premultiplyAlpha=!1,this.flipY=!0,this.unpackAlignment=4,this.colorSpace=h,this.userData={},this.updateRanges=[],this.version=0,this.onUpdate=null,this.renderTarget=null,this.isRenderTargetTexture=!1,this.isArrayTexture=!!(e&&e.depth&&e.depth>1),this.pmremVersion=0,this.isPMREMTexture=!1,this.normalized=!1}get width(){return this.source.getSize(Xe).x}get height(){return this.source.getSize(Xe).y}get depth(){return this.source.getSize(Xe).z}get image(){return this.source.data}set image(e){this.source.data=e}updateMatrix(){this.matrix.setUvTransform(this.offset.x,this.offset.y,this.repeat.x,this.repeat.y,this.rotation,this.center.x,this.center.y)}addUpdateRange(e,t){this.updateRanges.push({start:e,count:t})}clearUpdateRanges(){this.updateRanges.length=0}clone(){return new this.constructor().copy(this)}copy(e){return this.name=e.name,this.source=e.source,this.mipmaps=e.mipmaps.slice(0),this.mapping=e.mapping,this.channel=e.channel,this.wrapS=e.wrapS,this.wrapT=e.wrapT,this.magFilter=e.magFilter,this.minFilter=e.minFilter,this.anisotropy=e.anisotropy,this.format=e.format,this.internalFormat=e.internalFormat,this.type=e.type,this.normalized=e.normalized,this.offset.copy(e.offset),this.repeat.copy(e.repeat),this.center.copy(e.center),this.rotation=e.rotation,this.matrixAutoUpdate=e.matrixAutoUpdate,this.matrix.copy(e.matrix),this.generateMipmaps=e.generateMipmaps,this.mipmapsAutoUpdate=e.mipmapsAutoUpdate,this.premultiplyAlpha=e.premultiplyAlpha,this.flipY=e.flipY,this.unpackAlignment=e.unpackAlignment,this.colorSpace=e.colorSpace,this.renderTarget=e.renderTarget,this.isRenderTargetTexture=e.isRenderTargetTexture,this.isPMREMTexture=e.isPMREMTexture,this.isArrayTexture=e.isArrayTexture,this.userData=JSON.parse(JSON.stringify(e.userData)),this.needsUpdate=!0,this}setValues(e){for(let t in e){let n=e[t];if(n===void 0){L(`Texture.setValues(): parameter '${t}' has value of undefined.`);continue}let r=this[t];r===void 0?L(`Texture.setValues(): property '${t}' does not exist.`):r&&n&&r.isVector2&&n.isVector2||r&&n&&r.isVector3&&n.isVector3||r&&n&&r.isMatrix3&&n.isMatrix3?r.copy(n):this[t]=n}}toJSON(e){let t=e===void 0||typeof e==`string`;if(!t&&e.textures[this.uuid]!==void 0)return e.textures[this.uuid];let n={metadata:{version:4.7,type:`Texture`,generator:`Texture.toJSON`},uuid:this.uuid,name:this.name,image:this.source.toJSON(e).uuid,mapping:this.mapping,channel:this.channel,repeat:[this.repeat.x,this.repeat.y],offset:[this.offset.x,this.offset.y],center:[this.center.x,this.center.y],rotation:this.rotation,wrap:[this.wrapS,this.wrapT],format:this.format,internalFormat:this.internalFormat,type:this.type,normalized:this.normalized,colorSpace:this.colorSpace,minFilter:this.minFilter,magFilter:this.magFilter,anisotropy:this.anisotropy,flipY:this.flipY,generateMipmaps:this.generateMipmaps,mipmapsAutoUpdate:this.mipmapsAutoUpdate,premultiplyAlpha:this.premultiplyAlpha,unpackAlignment:this.unpackAlignment};return Object.keys(this.userData).length>0&&(n.userData=this.userData),t||(e.textures[this.uuid]=n),n}dispose(){this.dispatchEvent({type:`dispose`})}transformUv(r){if(this.mapping!==300)return r;if(r.applyMatrix3(this.matrix),r.x<0||r.x>1)switch(this.wrapS){case e:r.x-=Math.floor(r.x);break;case t:r.x=r.x<0?0:1;break;case n:Math.abs(Math.floor(r.x)%2)===1?r.x=Math.ceil(r.x)-r.x:r.x-=Math.floor(r.x)}if(r.y<0||r.y>1)switch(this.wrapT){case e:r.y-=Math.floor(r.y);break;case t:r.y=r.y<0?0:1;break;case n:Math.abs(Math.floor(r.y)%2)===1?r.y=Math.ceil(r.y)-r.y:r.y-=Math.floor(r.y)}return this.flipY&&(r.y=1-r.y),r}set needsUpdate(e){e===!0&&(this.version++,this.source.needsUpdate=!0)}set needsPMREMUpdate(e){e===!0&&this.pmremVersion++}};Ze.DEFAULT_IMAGE=null,Ze.DEFAULT_MAPPING=300,Ze.DEFAULT_ANISOTROPY=1;var Qe=class{static{this.prototype.isVector4=!0}constructor(e=0,t=0,n=0,r=1){this.x=e,this.y=t,this.z=n,this.w=r}get width(){return this.z}set width(e){this.z=e}get height(){return this.w}set height(e){this.w=e}set(e,t,n,r){return this.x=e,this.y=t,this.z=n,this.w=r,this}setScalar(e){return this.x=e,this.y=e,this.z=e,this.w=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setZ(e){return this.z=e,this}setW(e){return this.w=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;case 2:this.z=t;break;case 3:this.w=t;break;default:throw Error(`THREE.Vector4: index is out of range: `+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;case 2:return this.z;case 3:return this.w;default:throw Error(`THREE.Vector4: index is out of range: `+e)}}clone(){return new this.constructor(this.x,this.y,this.z,this.w)}copy(e){return this.x=e.x,this.y=e.y,this.z=e.z,this.w=e.w===void 0?1:e.w,this}add(e){return this.x+=e.x,this.y+=e.y,this.z+=e.z,this.w+=e.w,this}addScalar(e){return this.x+=e,this.y+=e,this.z+=e,this.w+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this.z=e.z+t.z,this.w=e.w+t.w,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this.z+=e.z*t,this.w+=e.w*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this.z-=e.z,this.w-=e.w,this}subScalar(e){return this.x-=e,this.y-=e,this.z-=e,this.w-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this.z=e.z-t.z,this.w=e.w-t.w,this}multiply(e){return this.x*=e.x,this.y*=e.y,this.z*=e.z,this.w*=e.w,this}multiplyScalar(e){return this.x*=e,this.y*=e,this.z*=e,this.w*=e,this}applyMatrix4(e){let t=this.x,n=this.y,r=this.z,i=this.w,a=e.elements;return this.x=a[0]*t+a[4]*n+a[8]*r+a[12]*i,this.y=a[1]*t+a[5]*n+a[9]*r+a[13]*i,this.z=a[2]*t+a[6]*n+a[10]*r+a[14]*i,this.w=a[3]*t+a[7]*n+a[11]*r+a[15]*i,this}divide(e){return this.x/=e.x,this.y/=e.y,this.z/=e.z,this.w/=e.w,this}divideScalar(e){return this.multiplyScalar(1/e)}setAxisAngleFromQuaternion(e){this.w=2*Math.acos(e.w);let t=Math.sqrt(1-e.w*e.w);return t<1e-4?(this.x=1,this.y=0,this.z=0):(this.x=e.x/t,this.y=e.y/t,this.z=e.z/t),this}setAxisAngleFromRotationMatrix(e){let t,n,r,i,a=.01,o=.1,s=e.elements,c=s[0],l=s[4],u=s[8],d=s[1],f=s[5],p=s[9],m=s[2],h=s[6],g=s[10];if(Math.abs(l-d)<a&&Math.abs(u-m)<a&&Math.abs(p-h)<a){if(Math.abs(l+d)<o&&Math.abs(u+m)<o&&Math.abs(p+h)<o&&Math.abs(c+f+g-3)<o)return this.set(1,0,0,0),this;t=Math.PI;let e=(c+1)/2,s=(f+1)/2,_=(g+1)/2,v=(l+d)/4,y=(u+m)/4,b=(p+h)/4;return e>s&&e>_?e<a?(n=0,r=.707106781,i=.707106781):(n=Math.sqrt(e),r=v/n,i=y/n):s>_?s<a?(n=.707106781,r=0,i=.707106781):(r=Math.sqrt(s),n=v/r,i=b/r):_<a?(n=.707106781,r=.707106781,i=0):(i=Math.sqrt(_),n=y/i,r=b/i),this.set(n,r,i,t),this}let _=Math.sqrt((h-p)*(h-p)+(u-m)*(u-m)+(d-l)*(d-l));return Math.abs(_)<.001&&(_=1),this.x=(h-p)/_,this.y=(u-m)/_,this.z=(d-l)/_,this.w=Math.acos((c+f+g-1)/2),this}setFromMatrixPosition(e){let t=e.elements;return this.x=t[12],this.y=t[13],this.z=t[14],this.w=t[15],this}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this.z=Math.min(this.z,e.z),this.w=Math.min(this.w,e.w),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this.z=Math.max(this.z,e.z),this.w=Math.max(this.w,e.w),this}clamp(e,t){return this.x=V(this.x,e.x,t.x),this.y=V(this.y,e.y,t.y),this.z=V(this.z,e.z,t.z),this.w=V(this.w,e.w,t.w),this}clampScalar(e,t){return this.x=V(this.x,e,t),this.y=V(this.y,e,t),this.z=V(this.z,e,t),this.w=V(this.w,e,t),this}clampLength(e,t){let n=this.length();return this.divideScalar(n||1).multiplyScalar(V(n,e,t))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this.z=Math.floor(this.z),this.w=Math.floor(this.w),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this.z=Math.ceil(this.z),this.w=Math.ceil(this.w),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this.z=Math.round(this.z),this.w=Math.round(this.w),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this.z=Math.trunc(this.z),this.w=Math.trunc(this.w),this}negate(){return this.x=-this.x,this.y=-this.y,this.z=-this.z,this.w=-this.w,this}dot(e){return this.x*e.x+this.y*e.y+this.z*e.z+this.w*e.w}lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z+this.w*this.w}length(){return Math.sqrt(this.x*this.x+this.y*this.y+this.z*this.z+this.w*this.w)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)+Math.abs(this.z)+Math.abs(this.w)}normalize(){return this.divideScalar(this.length()||1)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this.z+=(e.z-this.z)*t,this.w+=(e.w-this.w)*t,this}lerpVectors(e,t,n){return this.x=e.x+(t.x-e.x)*n,this.y=e.y+(t.y-e.y)*n,this.z=e.z+(t.z-e.z)*n,this.w=e.w+(t.w-e.w)*n,this}equals(e){return e.x===this.x&&e.y===this.y&&e.z===this.z&&e.w===this.w}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this.z=e[t+2],this.w=e[t+3],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e[t+2]=this.z,e[t+3]=this.w,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this.z=e.getZ(t),this.w=e.getW(t),this}random(){return this.x=Math.random(),this.y=Math.random(),this.z=Math.random(),this.w=Math.random(),this}*[Symbol.iterator](){yield this.x,yield this.y,yield this.z,yield this.w}},$e=class extends B{constructor(e=1,t=1,n={}){super(),n=Object.assign({generateMipmaps:!1,internalFormat:null,minFilter:i,depthBuffer:!0,stencilBuffer:!1,resolveColorBuffer:!0,resolveDepthBuffer:!0,resolveStencilBuffer:!0,storeMultisampledColorBuffer:!0,storeMultisampledDepthBuffer:!0,storeMultisampledStencilBuffer:!0,depthTexture:null,samples:0,count:1,depth:1,multiview:!1,useArrayDepthTexture:!1},n),this.isRenderTarget=!0,this.width=e,this.height=t,this.depth=n.depth,this.scissor=new Qe(0,0,e,t),this.scissorTest=!1,this.viewport=new Qe(0,0,e,t),this.textures=[];let r=n.count;for(let i=0;i<r;i++)this.textures[i]=new Ze({width:e,height:t,depth:n.depth}),this.textures[i].isRenderTargetTexture=!0,this.textures[i].renderTarget=this;this._setTextureOptions(n),this.depthBuffer=n.depthBuffer,this.stencilBuffer=n.stencilBuffer,this.resolveColorBuffer=n.resolveColorBuffer,this.resolveDepthBuffer=n.resolveDepthBuffer,this.resolveStencilBuffer=n.resolveStencilBuffer,this.storeMultisampledColorBuffer=n.storeMultisampledColorBuffer,this.storeMultisampledDepthBuffer=n.storeMultisampledDepthBuffer,this.storeMultisampledStencilBuffer=n.storeMultisampledStencilBuffer,this._depthTexture=null,this.depthTexture=n.depthTexture,this.samples=n.samples,this.multiview=n.multiview,this.useArrayDepthTexture=n.useArrayDepthTexture}_setTextureOptions(e={}){let t={minFilter:i,generateMipmaps:!1,flipY:!1,internalFormat:null};e.mapping!==void 0&&(t.mapping=e.mapping),e.wrapS!==void 0&&(t.wrapS=e.wrapS),e.wrapT!==void 0&&(t.wrapT=e.wrapT),e.wrapR!==void 0&&(t.wrapR=e.wrapR),e.magFilter!==void 0&&(t.magFilter=e.magFilter),e.minFilter!==void 0&&(t.minFilter=e.minFilter),e.format!==void 0&&(t.format=e.format),e.type!==void 0&&(t.type=e.type),e.anisotropy!==void 0&&(t.anisotropy=e.anisotropy),e.colorSpace!==void 0&&(t.colorSpace=e.colorSpace),e.flipY!==void 0&&(t.flipY=e.flipY),e.generateMipmaps!==void 0&&(t.generateMipmaps=e.generateMipmaps),e.mipmapsAutoUpdate!==void 0&&(t.mipmapsAutoUpdate=e.mipmapsAutoUpdate),e.internalFormat!==void 0&&(t.internalFormat=e.internalFormat);for(let e=0;e<this.textures.length;e++)this.textures[e].setValues(t)}get texture(){return this.textures[0]}set texture(e){this.textures[0]=e}set depthTexture(e){this._depthTexture!==null&&this._depthTexture.renderTarget===this&&(this._depthTexture.renderTarget=null),e!==null&&e.renderTarget===null&&(e.renderTarget=this),this._depthTexture=e}get depthTexture(){return this._depthTexture}setSize(e,t,n=1){if(this.width!==e||this.height!==t||this.depth!==n){this.width=e,this.height=t,this.depth=n;for(let r=0,i=this.textures.length;r<i;r++)this.textures[r].image.width=e,this.textures[r].image.height=t,this.textures[r].image.depth=n,this.textures[r].isData3DTexture!==!0&&(this.textures[r].isArrayTexture=this.textures[r].image.depth>1);this.dispose()}this.viewport.set(0,0,e,t),this.scissor.set(0,0,e,t)}clone(){return new this.constructor().copy(this)}copy(e){this.width=e.width,this.height=e.height,this.depth=e.depth,this.scissor.copy(e.scissor),this.scissorTest=e.scissorTest,this.viewport.copy(e.viewport),this.textures.length=0;for(let t=0,n=e.textures.length;t<n;t++){this.textures[t]=e.textures[t].clone(),this.textures[t].isRenderTargetTexture=!0,this.textures[t].renderTarget=this;let n=Object.assign({},e.textures[t].image);this.textures[t].source=new qe(n)}if(this.depthBuffer=e.depthBuffer,this.stencilBuffer=e.stencilBuffer,this.resolveColorBuffer=e.resolveColorBuffer,this.resolveDepthBuffer=e.resolveDepthBuffer,this.resolveStencilBuffer=e.resolveStencilBuffer,this.storeMultisampledColorBuffer=e.storeMultisampledColorBuffer,this.storeMultisampledDepthBuffer=e.storeMultisampledDepthBuffer,this.storeMultisampledStencilBuffer=e.storeMultisampledStencilBuffer,e.depthTexture!==null){if(e.depthTexture.renderTarget===e){let t=e.depthTexture.clone();t.renderTarget=null,this.depthTexture=t}else this.depthTexture=e.depthTexture}else this.depthTexture=null;return this.samples=e.samples,this.multiview=e.multiview,this.useArrayDepthTexture=e.useArrayDepthTexture,this}dispose(){this.dispatchEvent({type:`dispose`})}},et=class extends $e{constructor(e=1,t=1,n={}){super(e,t,n),this.isWebGLRenderTarget=!0}},tt=class extends Ze{constructor(e=null,n=1,i=1,a=1){super(null),this.isDataArrayTexture=!0,this.image={data:e,width:n,height:i,depth:a},this.magFilter=r,this.minFilter=r,this.wrapR=t,this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1,this.layerUpdates=new Set}copy(e){return super.copy(e),this.wrapR=e.wrapR,this}addLayerUpdate(e){this.layerUpdates.add(e)}clearLayerUpdates(){this.layerUpdates.clear()}},nt=class extends Ze{constructor(e=null,n=1,i=1,a=1){super(null),this.isData3DTexture=!0,this.image={data:e,width:n,height:i,depth:a},this.magFilter=r,this.minFilter=r,this.wrapR=t,this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1}copy(e){return super.copy(e),this.wrapR=e.wrapR,this}},rt=class e{static{this.prototype.isMatrix4=!0}constructor(e,t,n,r,i,a,o,s,c,l,u,d,f,p,m,h){this.elements=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],e!==void 0&&this.set(e,t,n,r,i,a,o,s,c,l,u,d,f,p,m,h)}set(e,t,n,r,i,a,o,s,c,l,u,d,f,p,m,h){let g=this.elements;return g[0]=e,g[4]=t,g[8]=n,g[12]=r,g[1]=i,g[5]=a,g[9]=o,g[13]=s,g[2]=c,g[6]=l,g[10]=u,g[14]=d,g[3]=f,g[7]=p,g[11]=m,g[15]=h,this}identity(){return this.set(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1),this}clone(){return new e().fromArray(this.elements)}copy(e){let t=this.elements,n=e.elements;return t[0]=n[0],t[1]=n[1],t[2]=n[2],t[3]=n[3],t[4]=n[4],t[5]=n[5],t[6]=n[6],t[7]=n[7],t[8]=n[8],t[9]=n[9],t[10]=n[10],t[11]=n[11],t[12]=n[12],t[13]=n[13],t[14]=n[14],t[15]=n[15],this}copyPosition(e){let t=this.elements,n=e.elements;return t[12]=n[12],t[13]=n[13],t[14]=n[14],this}setFromMatrix3(e){let t=e.elements;return this.set(t[0],t[3],t[6],0,t[1],t[4],t[7],0,t[2],t[5],t[8],0,0,0,0,1),this}extractBasis(e,t,n){return this.determinantAffine()===0?(e.set(1,0,0),t.set(0,1,0),n.set(0,0,1),this):(e.setFromMatrixColumn(this,0),t.setFromMatrixColumn(this,1),n.setFromMatrixColumn(this,2),this)}makeBasis(e,t,n){return this.set(e.x,t.x,n.x,0,e.y,t.y,n.y,0,e.z,t.z,n.z,0,0,0,0,1),this}extractRotation(e){if(e.determinantAffine()===0)return this.identity();let t=this.elements,n=e.elements,r=1/it.setFromMatrixColumn(e,0).length(),i=1/it.setFromMatrixColumn(e,1).length(),a=1/it.setFromMatrixColumn(e,2).length();return t[0]=n[0]*r,t[1]=n[1]*r,t[2]=n[2]*r,t[3]=0,t[4]=n[4]*i,t[5]=n[5]*i,t[6]=n[6]*i,t[7]=0,t[8]=n[8]*a,t[9]=n[9]*a,t[10]=n[10]*a,t[11]=0,t[12]=0,t[13]=0,t[14]=0,t[15]=1,this}makeRotationFromEuler(e){let t=this.elements,n=e.x,r=e.y,i=e.z,a=Math.cos(n),o=Math.sin(n),s=Math.cos(r),c=Math.sin(r),l=Math.cos(i),u=Math.sin(i);if(e.order===`XYZ`){let e=a*l,n=a*u,r=o*l,i=o*u;t[0]=s*l,t[4]=-s*u,t[8]=c,t[1]=n+r*c,t[5]=e-i*c,t[9]=-o*s,t[2]=i-e*c,t[6]=r+n*c,t[10]=a*s}else if(e.order===`YXZ`){let e=s*l,n=s*u,r=c*l,i=c*u;t[0]=e+i*o,t[4]=r*o-n,t[8]=a*c,t[1]=a*u,t[5]=a*l,t[9]=-o,t[2]=n*o-r,t[6]=i+e*o,t[10]=a*s}else if(e.order===`ZXY`){let e=s*l,n=s*u,r=c*l,i=c*u;t[0]=e-i*o,t[4]=-a*u,t[8]=r+n*o,t[1]=n+r*o,t[5]=a*l,t[9]=i-e*o,t[2]=-a*c,t[6]=o,t[10]=a*s}else if(e.order===`ZYX`){let e=a*l,n=a*u,r=o*l,i=o*u;t[0]=s*l,t[4]=r*c-n,t[8]=e*c+i,t[1]=s*u,t[5]=i*c+e,t[9]=n*c-r,t[2]=-c,t[6]=o*s,t[10]=a*s}else if(e.order===`YZX`){let e=a*s,n=a*c,r=o*s,i=o*c;t[0]=s*l,t[4]=i-e*u,t[8]=r*u+n,t[1]=u,t[5]=a*l,t[9]=-o*l,t[2]=-c*l,t[6]=n*u+r,t[10]=e-i*u}else if(e.order===`XZY`){let e=a*s,n=a*c,r=o*s,i=o*c;t[0]=s*l,t[4]=-u,t[8]=c*l,t[1]=e*u+i,t[5]=a*l,t[9]=n*u-r,t[2]=r*u-n,t[6]=o*l,t[10]=i*u+e}return t[3]=0,t[7]=0,t[11]=0,t[12]=0,t[13]=0,t[14]=0,t[15]=1,this}makeRotationFromQuaternion(e){return this.compose(ot,e,st)}lookAt(e,t,n){let r=this.elements;return ut.subVectors(e,t),ut.lengthSq()===0&&(ut.z=1),ut.normalize(),ct.crossVectors(n,ut),ct.lengthSq()===0&&(Math.abs(n.z)===1?ut.x+=1e-4:ut.z+=1e-4,ut.normalize(),ct.crossVectors(n,ut)),ct.normalize(),lt.crossVectors(ut,ct),r[0]=ct.x,r[4]=lt.x,r[8]=ut.x,r[1]=ct.y,r[5]=lt.y,r[9]=ut.y,r[2]=ct.z,r[6]=lt.z,r[10]=ut.z,this}multiply(e){return this.multiplyMatrices(this,e)}premultiply(e){return this.multiplyMatrices(e,this)}multiplyMatrices(e,t){let n=e.elements,r=t.elements,i=this.elements,a=n[0],o=n[4],s=n[8],c=n[12],l=n[1],u=n[5],d=n[9],f=n[13],p=n[2],m=n[6],h=n[10],g=n[14],_=n[3],v=n[7],y=n[11],b=n[15],x=r[0],S=r[4],C=r[8],w=r[12],T=r[1],E=r[5],D=r[9],O=r[13],k=r[2],A=r[6],j=r[10],M=r[14],N=r[3],P=r[7],ee=r[11],te=r[15];return i[0]=a*x+o*T+s*k+c*N,i[4]=a*S+o*E+s*A+c*P,i[8]=a*C+o*D+s*j+c*ee,i[12]=a*w+o*O+s*M+c*te,i[1]=l*x+u*T+d*k+f*N,i[5]=l*S+u*E+d*A+f*P,i[9]=l*C+u*D+d*j+f*ee,i[13]=l*w+u*O+d*M+f*te,i[2]=p*x+m*T+h*k+g*N,i[6]=p*S+m*E+h*A+g*P,i[10]=p*C+m*D+h*j+g*ee,i[14]=p*w+m*O+h*M+g*te,i[3]=_*x+v*T+y*k+b*N,i[7]=_*S+v*E+y*A+b*P,i[11]=_*C+v*D+y*j+b*ee,i[15]=_*w+v*O+y*M+b*te,this}multiplyScalar(e){let t=this.elements;return t[0]*=e,t[4]*=e,t[8]*=e,t[12]*=e,t[1]*=e,t[5]*=e,t[9]*=e,t[13]*=e,t[2]*=e,t[6]*=e,t[10]*=e,t[14]*=e,t[3]*=e,t[7]*=e,t[11]*=e,t[15]*=e,this}determinant(){let e=this.elements,t=e[0],n=e[4],r=e[8],i=e[12],a=e[1],o=e[5],s=e[9],c=e[13],l=e[2],u=e[6],d=e[10],f=e[14],p=e[3],m=e[7],h=e[11],g=e[15],_=s*f-c*d,v=o*f-c*u,y=o*d-s*u,b=a*f-c*l,x=a*d-s*l,S=a*u-o*l;return t*(m*_-h*v+g*y)-n*(p*_-h*b+g*x)+r*(p*v-m*b+g*S)-i*(p*y-m*x+h*S)}determinantAffine(){let e=this.elements,t=e[0],n=e[4],r=e[8],i=e[1],a=e[5],o=e[9],s=e[2],c=e[6],l=e[10];return t*(a*l-o*c)-n*(i*l-o*s)+r*(i*c-a*s)}transpose(){let e=this.elements,t;return t=e[1],e[1]=e[4],e[4]=t,t=e[2],e[2]=e[8],e[8]=t,t=e[6],e[6]=e[9],e[9]=t,t=e[3],e[3]=e[12],e[12]=t,t=e[7],e[7]=e[13],e[13]=t,t=e[11],e[11]=e[14],e[14]=t,this}setPosition(e,t,n){let r=this.elements;return e.isVector3?(r[12]=e.x,r[13]=e.y,r[14]=e.z):(r[12]=e,r[13]=t,r[14]=n),this}invert(){let e=this.elements,t=e[0],n=e[1],r=e[2],i=e[3],a=e[4],o=e[5],s=e[6],c=e[7],l=e[8],u=e[9],d=e[10],f=e[11],p=e[12],m=e[13],h=e[14],g=e[15],_=t*o-n*a,v=t*s-r*a,y=t*c-i*a,b=n*s-r*o,x=n*c-i*o,S=r*c-i*s,C=l*m-u*p,w=l*h-d*p,T=l*g-f*p,E=u*h-d*m,D=u*g-f*m,O=d*g-f*h,k=_*O-v*D+y*E+b*T-x*w+S*C;if(k===0)return this.set(0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0);let A=1/k;return e[0]=(o*O-s*D+c*E)*A,e[1]=(r*D-n*O-i*E)*A,e[2]=(m*S-h*x+g*b)*A,e[3]=(d*x-u*S-f*b)*A,e[4]=(s*T-a*O-c*w)*A,e[5]=(t*O-r*T+i*w)*A,e[6]=(h*y-p*S-g*v)*A,e[7]=(l*S-d*y+f*v)*A,e[8]=(a*D-o*T+c*C)*A,e[9]=(n*T-t*D-i*C)*A,e[10]=(p*x-m*y+g*_)*A,e[11]=(u*y-l*x-f*_)*A,e[12]=(o*w-a*E-s*C)*A,e[13]=(t*E-n*w+r*C)*A,e[14]=(m*v-p*b-h*_)*A,e[15]=(l*b-u*v+d*_)*A,this}scale(e){let t=this.elements,n=e.x,r=e.y,i=e.z;return t[0]*=n,t[4]*=r,t[8]*=i,t[1]*=n,t[5]*=r,t[9]*=i,t[2]*=n,t[6]*=r,t[10]*=i,t[3]*=n,t[7]*=r,t[11]*=i,this}getMaxScaleOnAxis(){let e=this.elements,t=e[0]*e[0]+e[1]*e[1]+e[2]*e[2],n=e[4]*e[4]+e[5]*e[5]+e[6]*e[6],r=e[8]*e[8]+e[9]*e[9]+e[10]*e[10];return Math.sqrt(Math.max(t,n,r))}makeTranslation(e,t,n){return e.isVector3?this.set(1,0,0,e.x,0,1,0,e.y,0,0,1,e.z,0,0,0,1):this.set(1,0,0,e,0,1,0,t,0,0,1,n,0,0,0,1),this}makeRotationX(e){let t=Math.cos(e),n=Math.sin(e);return this.set(1,0,0,0,0,t,-n,0,0,n,t,0,0,0,0,1),this}makeRotationY(e){let t=Math.cos(e),n=Math.sin(e);return this.set(t,0,n,0,0,1,0,0,-n,0,t,0,0,0,0,1),this}makeRotationZ(e){let t=Math.cos(e),n=Math.sin(e);return this.set(t,-n,0,0,n,t,0,0,0,0,1,0,0,0,0,1),this}makeRotationAxis(e,t){let n=Math.cos(t),r=Math.sin(t),i=1-n,a=e.x,o=e.y,s=e.z,c=i*a,l=i*o;return this.set(c*a+n,c*o-r*s,c*s+r*o,0,c*o+r*s,l*o+n,l*s-r*a,0,c*s-r*o,l*s+r*a,i*s*s+n,0,0,0,0,1),this}makeScale(e,t,n){return this.set(e,0,0,0,0,t,0,0,0,0,n,0,0,0,0,1),this}makeShear(e,t,n,r,i,a){return this.set(1,n,i,0,e,1,a,0,t,r,1,0,0,0,0,1),this}compose(e,t,n){let r=this.elements,i=t._x,a=t._y,o=t._z,s=t._w,c=i+i,l=a+a,u=o+o,d=i*c,f=i*l,p=i*u,m=a*l,h=a*u,g=o*u,_=s*c,v=s*l,y=s*u,b=n.x,x=n.y,S=n.z;return r[0]=(1-(m+g))*b,r[1]=(f+y)*b,r[2]=(p-v)*b,r[3]=0,r[4]=(f-y)*x,r[5]=(1-(d+g))*x,r[6]=(h+_)*x,r[7]=0,r[8]=(p+v)*S,r[9]=(h-_)*S,r[10]=(1-(d+m))*S,r[11]=0,r[12]=e.x,r[13]=e.y,r[14]=e.z,r[15]=1,this}decompose(e,t,n){let r=this.elements;e.x=r[12],e.y=r[13],e.z=r[14];let i=this.determinantAffine();if(i===0)return n.set(1,1,1),t.identity(),this;let a=it.set(r[0],r[1],r[2]).length(),o=it.set(r[4],r[5],r[6]).length(),s=it.set(r[8],r[9],r[10]).length();i<0&&(a=-a),at.copy(this);let c=1/a,l=1/o,u=1/s;return at.elements[0]*=c,at.elements[1]*=c,at.elements[2]*=c,at.elements[4]*=l,at.elements[5]*=l,at.elements[6]*=l,at.elements[8]*=u,at.elements[9]*=u,at.elements[10]*=u,t.setFromRotationMatrix(at),n.x=a,n.y=o,n.z=s,this}makePerspective(e,t,n,r,i,a,o=te,s=!1){let c=this.elements,l=2*i/(t-e),u=2*i/(n-r),d=(t+e)/(t-e),f=(n+r)/(n-r),p,m;if(s)p=i/(a-i),m=a*i/(a-i);else if(o===2e3)p=-(a+i)/(a-i),m=-2*a*i/(a-i);else if(o===2001)p=-a/(a-i),m=-a*i/(a-i);else throw Error(`THREE.Matrix4.makePerspective(): Invalid coordinate system: `+o);return c[0]=l,c[4]=0,c[8]=d,c[12]=0,c[1]=0,c[5]=u,c[9]=f,c[13]=0,c[2]=0,c[6]=0,c[10]=p,c[14]=m,c[3]=0,c[7]=0,c[11]=-1,c[15]=0,this}makeOrthographic(e,t,n,r,i,a,o=te,s=!1){let c=this.elements,l=2/(t-e),u=2/(n-r),d=-(t+e)/(t-e),f=-(n+r)/(n-r),p,m;if(s)p=1/(a-i),m=a/(a-i);else if(o===2e3)p=-2/(a-i),m=-(a+i)/(a-i);else if(o===2001)p=-1/(a-i),m=-i/(a-i);else throw Error(`THREE.Matrix4.makeOrthographic(): Invalid coordinate system: `+o);return c[0]=l,c[4]=0,c[8]=0,c[12]=d,c[1]=0,c[5]=u,c[9]=0,c[13]=f,c[2]=0,c[6]=0,c[10]=p,c[14]=m,c[3]=0,c[7]=0,c[11]=0,c[15]=1,this}equals(e){let t=this.elements,n=e.elements;for(let e=0;e<16;e++)if(t[e]!==n[e])return!1;return!0}fromArray(e,t=0){for(let n=0;n<16;n++)this.elements[n]=e[n+t];return this}toArray(e=[],t=0){let n=this.elements;return e[t]=n[0],e[t+1]=n[1],e[t+2]=n[2],e[t+3]=n[3],e[t+4]=n[4],e[t+5]=n[5],e[t+6]=n[6],e[t+7]=n[7],e[t+8]=n[8],e[t+9]=n[9],e[t+10]=n[10],e[t+11]=n[11],e[t+12]=n[12],e[t+13]=n[13],e[t+14]=n[14],e[t+15]=n[15],e}},it=new W,at=new rt,ot=new W(0,0,0),st=new W(1,1,1),ct=new W,lt=new W,ut=new W,dt=new rt,ft=new Fe,pt=class e{constructor(t=0,n=0,r=0,i=e.DEFAULT_ORDER){this.isEuler=!0,this._x=t,this._y=n,this._z=r,this._order=i}get x(){return this._x}set x(e){this._x=e,this._onChangeCallback()}get y(){return this._y}set y(e){this._y=e,this._onChangeCallback()}get z(){return this._z}set z(e){this._z=e,this._onChangeCallback()}get order(){return this._order}set order(e){this._order=e,this._onChangeCallback()}set(e,t,n,r=this._order){return this._x=e,this._y=t,this._z=n,this._order=r,this._onChangeCallback(),this}clone(){return new this.constructor(this._x,this._y,this._z,this._order)}copy(e){return this._x=e._x,this._y=e._y,this._z=e._z,this._order=e._order,this._onChangeCallback(),this}setFromRotationMatrix(e,t=this._order,n=!0){let r=e.elements,i=r[0],a=r[4],o=r[8],s=r[1],c=r[5],l=r[9],u=r[2],d=r[6],f=r[10];switch(t){case`XYZ`:this._y=Math.asin(V(o,-1,1)),Math.abs(o)<.9999999?(this._x=Math.atan2(-l,f),this._z=Math.atan2(-a,i)):(this._x=Math.atan2(d,c),this._z=0);break;case`YXZ`:this._x=Math.asin(-V(l,-1,1)),Math.abs(l)<.9999999?(this._y=Math.atan2(o,f),this._z=Math.atan2(s,c)):(this._y=Math.atan2(-u,i),this._z=0);break;case`ZXY`:this._x=Math.asin(V(d,-1,1)),Math.abs(d)<.9999999?(this._y=Math.atan2(-u,f),this._z=Math.atan2(-a,c)):(this._y=0,this._z=Math.atan2(s,i));break;case`ZYX`:this._y=Math.asin(-V(u,-1,1)),Math.abs(u)<.9999999?(this._x=Math.atan2(d,f),this._z=Math.atan2(s,i)):(this._x=0,this._z=Math.atan2(-a,c));break;case`YZX`:this._z=Math.asin(V(s,-1,1)),Math.abs(s)<.9999999?(this._x=Math.atan2(-l,c),this._y=Math.atan2(-u,i)):(this._x=0,this._y=Math.atan2(o,f));break;case`XZY`:this._z=Math.asin(-V(a,-1,1)),Math.abs(a)<.9999999?(this._x=Math.atan2(d,c),this._y=Math.atan2(o,i)):(this._x=Math.atan2(-l,f),this._y=0);break;default:L(`Euler: .setFromRotationMatrix() encountered an unknown order: `+t)}return this._order=t,n===!0&&this._onChangeCallback(),this}setFromQuaternion(e,t,n){return dt.makeRotationFromQuaternion(e),this.setFromRotationMatrix(dt,t,n)}setFromVector3(e,t=this._order){return this.set(e.x,e.y,e.z,t)}reorder(e){return ft.setFromEuler(this),this.setFromQuaternion(ft,e)}equals(e){return e._x===this._x&&e._y===this._y&&e._z===this._z&&e._order===this._order}fromArray(e){return this._x=e[0],this._y=e[1],this._z=e[2],e[3]!==void 0&&(this._order=e[3]),this._onChangeCallback(),this}toArray(e=[],t=0){return e[t]=this._x,e[t+1]=this._y,e[t+2]=this._z,e[t+3]=this._order,e}_onChange(e){return this._onChangeCallback=e,this}_onChangeCallback(){}*[Symbol.iterator](){yield this._x,yield this._y,yield this._z,yield this._order}};pt.DEFAULT_ORDER=`XYZ`;var mt=class{constructor(){this.mask=1}set(e){this.mask=1<<e>>>0}enable(e){this.mask|=1<<e}enableAll(){this.mask=-1}toggle(e){this.mask^=1<<e}disable(e){this.mask&=~(1<<e)}disableAll(){this.mask=0}test(e){return(this.mask&e.mask)!==0}isEnabled(e){return!!(this.mask&1<<e)}},ht=0,gt=new W,_t=new Fe,vt=new rt,yt=new W,bt=new W,xt=new W,St=new Fe,Ct=new W(1,0,0),wt=new W(0,1,0),Tt=new W(0,0,1),Et={type:`added`},Dt={type:`removed`},Ot={type:`childadded`,child:null},kt={type:`childremoved`,child:null},At=class e extends B{constructor(){super(),this.isObject3D=!0,Object.defineProperty(this,"id",{value:ht++}),this.uuid=pe(),this.name=``,this.type=`Object3D`,this.parent=null,this.children=[],this.up=e.DEFAULT_UP.clone();let t=new W,n=new pt,r=new Fe,i=new W(1,1,1);function a(){r.setFromEuler(n,!1)}function o(){n.setFromQuaternion(r,void 0,!1)}n._onChange(a),r._onChange(o),Object.defineProperties(this,{position:{configurable:!0,enumerable:!0,value:t},rotation:{configurable:!0,enumerable:!0,value:n},quaternion:{configurable:!0,enumerable:!0,value:r},scale:{configurable:!0,enumerable:!0,value:i},modelViewMatrix:{value:new rt},normalMatrix:{value:new Re}}),this.matrix=new rt,this.matrixWorld=new rt,this.matrixAutoUpdate=e.DEFAULT_MATRIX_AUTO_UPDATE,this.matrixWorldAutoUpdate=e.DEFAULT_MATRIX_WORLD_AUTO_UPDATE,this.matrixWorldNeedsUpdate=!1,this.layers=new mt,this.visible=!0,this.castShadow=!1,this.receiveShadow=!1,this.frustumCulled=!0,this.renderOrder=0,this.animations=[],this.customDepthMaterial=void 0,this.customDistanceMaterial=void 0,this.static=!1,this.userData={},this.pivot=null}onBeforeShadow(){}onAfterShadow(){}onBeforeRender(){}onAfterRender(){}applyMatrix4(e){this.matrixAutoUpdate&&this.updateMatrix(),this.matrix.premultiply(e),this.matrix.decompose(this.position,this.quaternion,this.scale),this.pivot!==null&&this.position.copy(this.pivot).applyMatrix4(this.matrix).sub(this.pivot)}applyQuaternion(e){return this.quaternion.premultiply(e),this}setRotationFromAxisAngle(e,t){this.quaternion.setFromAxisAngle(e,t)}setRotationFromEuler(e){this.quaternion.setFromEuler(e,!0)}setRotationFromMatrix(e){this.quaternion.setFromRotationMatrix(e)}setRotationFromQuaternion(e){this.quaternion.copy(e)}rotateOnAxis(e,t){return _t.setFromAxisAngle(e,t),this.quaternion.multiply(_t),this}rotateOnWorldAxis(e,t){return _t.setFromAxisAngle(e,t),this.quaternion.premultiply(_t),this}rotateX(e){return this.rotateOnAxis(Ct,e)}rotateY(e){return this.rotateOnAxis(wt,e)}rotateZ(e){return this.rotateOnAxis(Tt,e)}translateOnAxis(e,t){return gt.copy(e).applyQuaternion(this.quaternion),this.position.add(gt.multiplyScalar(t)),this}translateX(e){return this.translateOnAxis(Ct,e)}translateY(e){return this.translateOnAxis(wt,e)}translateZ(e){return this.translateOnAxis(Tt,e)}localToWorld(e){return this.updateWorldMatrix(!0,!1),e.applyMatrix4(this.matrixWorld)}worldToLocal(e){return this.updateWorldMatrix(!0,!1),e.applyMatrix4(vt.copy(this.matrixWorld).invert())}lookAt(e,t,n){e.isVector3?yt.copy(e):yt.set(e,t,n);let r=this.parent;this.updateWorldMatrix(!0,!1),bt.setFromMatrixPosition(this.matrixWorld),this.isCamera||this.isLight?vt.lookAt(bt,yt,this.up):vt.lookAt(yt,bt,this.up),this.quaternion.setFromRotationMatrix(vt),r&&(vt.extractRotation(r.matrixWorld),_t.setFromRotationMatrix(vt),this.quaternion.premultiply(_t.invert()))}add(e){if(arguments.length>1){for(let e=0;e<arguments.length;e++)this.add(arguments[e]);return this}return e===this?(R(`Object3D.add: object can't be added as a child of itself.`,e),this):(e&&e.isObject3D?(e.removeFromParent(),e.parent=this,this.children.push(e),e.dispatchEvent(Et),Ot.child=e,this.dispatchEvent(Ot),Ot.child=null):R(`Object3D.add: object not an instance of THREE.Object3D.`,e),this)}remove(e){if(arguments.length>1){for(let e=0;e<arguments.length;e++)this.remove(arguments[e]);return this}let t=this.children.indexOf(e);return t!==-1&&(e.parent=null,this.children.splice(t,1),e.dispatchEvent(Dt),kt.child=e,this.dispatchEvent(kt),kt.child=null),this}removeFromParent(){let e=this.parent;return e!==null&&e.remove(this),this}clear(){return this.remove(...this.children)}attach(e){return this.updateWorldMatrix(!0,!1),vt.copy(this.matrixWorld).invert(),e.parent!==null&&(e.parent.updateWorldMatrix(!0,!1),vt.multiply(e.parent.matrixWorld)),e.applyMatrix4(vt),e.removeFromParent(),e.parent=this,this.children.push(e),e.updateWorldMatrix(!1,!0),e.dispatchEvent(Et),Ot.child=e,this.dispatchEvent(Ot),Ot.child=null,this}getObjectById(e){return this.getObjectByProperty(`id`,e)}getObjectByName(e){return this.getObjectByProperty(`name`,e)}getObjectByProperty(e,t){if(this[e]===t)return this;for(let n=0,r=this.children.length;n<r;n++){let r=this.children[n].getObjectByProperty(e,t);if(r!==void 0)return r}}getObjectsByProperty(e,t,n=[]){this[e]===t&&n.push(this);let r=this.children;for(let i=0,a=r.length;i<a;i++)r[i].getObjectsByProperty(e,t,n);return n}getWorldPosition(e){return this.updateWorldMatrix(!0,!1),e.setFromMatrixPosition(this.matrixWorld)}getWorldQuaternion(e){return this.updateWorldMatrix(!0,!1),this.matrixWorld.decompose(bt,e,xt),e}getWorldScale(e){return this.updateWorldMatrix(!0,!1),this.matrixWorld.decompose(bt,St,e),e}getWorldDirection(e){this.updateWorldMatrix(!0,!1);let t=this.matrixWorld.elements;return e.set(t[8],t[9],t[10]).normalize()}raycast(){}intersectsFrustum(){return!0}traverse(e){e(this);let t=this.children;for(let n=0,r=t.length;n<r;n++)t[n].traverse(e)}traverseVisible(e){if(this.visible===!1)return;e(this);let t=this.children;for(let n=0,r=t.length;n<r;n++)t[n].traverseVisible(e)}traverseAncestors(e){let t=this.parent;t!==null&&(e(t),t.traverseAncestors(e))}updateMatrix(){this.matrix.compose(this.position,this.quaternion,this.scale);let e=this.pivot;if(e!==null){let t=e.x,n=e.y,r=e.z,i=this.matrix.elements;i[12]+=t-i[0]*t-i[4]*n-i[8]*r,i[13]+=n-i[1]*t-i[5]*n-i[9]*r,i[14]+=r-i[2]*t-i[6]*n-i[10]*r}this.matrixWorldNeedsUpdate=!0}updateMatrixWorld(e){this.matrixAutoUpdate&&this.updateMatrix(),(this.matrixWorldNeedsUpdate||e)&&(this.matrixWorldAutoUpdate===!0&&(this.parent===null?this.matrixWorld.copy(this.matrix):this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix)),this.matrixWorldNeedsUpdate=!1,e=!0);let t=this.children;for(let n=0,r=t.length;n<r;n++)t[n].updateMatrixWorld(e)}updateWorldMatrix(e,t,n=!1){let r=this.parent;if(e===!0&&r!==null&&r.updateWorldMatrix(!0,!1),this.matrixAutoUpdate&&this.updateMatrix(),(this.matrixWorldNeedsUpdate||n)&&(this.matrixWorldAutoUpdate===!0&&(this.parent===null?this.matrixWorld.copy(this.matrix):this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix)),this.matrixWorldNeedsUpdate=!1,n=!0),t===!0){let e=this.children;for(let t=0,r=e.length;t<r;t++)e[t].updateWorldMatrix(!1,!0,n)}}toJSON(e){let t=e===void 0||typeof e==`string`,n={};t&&(e={geometries:{},materials:{},textures:{},images:{},shapes:{},skeletons:{},animations:{},nodes:{}},n.metadata={version:4.7,type:`Object`,generator:`Object3D.toJSON`});let r={};r.uuid=this.uuid,r.type=this.type,r.name=this.name,r.castShadow=this.castShadow,r.receiveShadow=this.receiveShadow,r.visible=this.visible,r.frustumCulled=this.frustumCulled,r.renderOrder=this.renderOrder,r.static=this.static,r.matrixAutoUpdate=this.matrixAutoUpdate,Object.keys(this.userData).length>0&&(r.userData=this.userData),r.layers=this.layers.mask,r.matrix=this.matrix.toArray(),r.up=this.up.toArray(),this.pivot!==null&&(r.pivot=this.pivot.toArray()),this.morphTargetDictionary!==void 0&&(r.morphTargetDictionary=Object.assign({},this.morphTargetDictionary)),this.morphTargetInfluences!==void 0&&(r.morphTargetInfluences=this.morphTargetInfluences.slice()),this.isInstancedMesh&&(r.type=`InstancedMesh`,r.count=this.count,r.instanceMatrix=this.instanceMatrix.toJSON(),this.instanceColor!==null&&(r.instanceColor=this.instanceColor.toJSON())),this.isBatchedMesh&&(r.type=`BatchedMesh`,r.perObjectFrustumCulled=this.perObjectFrustumCulled,r.sortObjects=this.sortObjects,r.drawRanges=this._drawRanges,r.reservedRanges=this._reservedRanges,r.geometryInfo=this._geometryInfo.map(e=>({...e,boundingBox:e.boundingBox?e.boundingBox.toJSON():void 0,boundingSphere:e.boundingSphere?e.boundingSphere.toJSON():void 0})),r.instanceInfo=this._instanceInfo.map(e=>({...e})),r.availableInstanceIds=this._availableInstanceIds.slice(),r.availableGeometryIds=this._availableGeometryIds.slice(),r.nextIndexStart=this._nextIndexStart,r.nextVertexStart=this._nextVertexStart,r.geometryCount=this._geometryCount,r.maxInstanceCount=this._maxInstanceCount,r.maxVertexCount=this._maxVertexCount,r.maxIndexCount=this._maxIndexCount,r.geometryInitialized=this._geometryInitialized,r.matricesTexture=this._matricesTexture.toJSON(e),r.indirectTexture=this._indirectTexture.toJSON(e),this._colorsTexture!==null&&(r.colorsTexture=this._colorsTexture.toJSON(e)),this.boundingSphere!==null&&(r.boundingSphere=this.boundingSphere.toJSON()),this.boundingBox!==null&&(r.boundingBox=this.boundingBox.toJSON()));function i(t,n){return t[n.uuid]===void 0&&(t[n.uuid]=n.toJSON(e)),n.uuid}if(this.isScene)this.background&&(this.background.isColor?r.background=this.background.toJSON():this.background.isTexture&&(r.background=this.background.toJSON(e).uuid)),this.environment&&this.environment.isTexture&&this.environment.isRenderTargetTexture!==!0&&(r.environment=this.environment.toJSON(e).uuid);else if(this.isMesh||this.isLine||this.isPoints){r.geometry=i(e.geometries,this.geometry);let t=this.geometry.parameters;if(t!==void 0&&t.shapes!==void 0){let n=t.shapes;if(Array.isArray(n))for(let t=0,r=n.length;t<r;t++){let r=n[t];i(e.shapes,r)}else i(e.shapes,n)}}if(this.isSkinnedMesh&&(r.bindMode=this.bindMode,r.bindMatrix=this.bindMatrix.toArray(),this.skeleton!==void 0&&(i(e.skeletons,this.skeleton),r.skeleton=this.skeleton.uuid)),this.material!==void 0){if(Array.isArray(this.material)){let t=[];for(let n=0,r=this.material.length;n<r;n++)t.push(i(e.materials,this.material[n]));r.material=t}else r.material=i(e.materials,this.material)}if(this.children.length>0){r.children=[];for(let t=0;t<this.children.length;t++)r.children.push(this.children[t].toJSON(e).object)}if(this.animations.length>0){r.animations=[];for(let t=0;t<this.animations.length;t++){let n=this.animations[t];r.animations.push(i(e.animations,n))}}if(t){let t=a(e.geometries),r=a(e.materials),i=a(e.textures),o=a(e.images),s=a(e.shapes),c=a(e.skeletons),l=a(e.animations),u=a(e.nodes);t.length>0&&(n.geometries=t),r.length>0&&(n.materials=r),i.length>0&&(n.textures=i),o.length>0&&(n.images=o),s.length>0&&(n.shapes=s),c.length>0&&(n.skeletons=c),l.length>0&&(n.animations=l),u.length>0&&(n.nodes=u)}return n.object=r,n;function a(e){let t=[];for(let n in e){let r=e[n];delete r.metadata,t.push(r)}return t}}clone(e){return new this.constructor().copy(this,e)}copy(e,t=!0){if(this.name=e.name,this.up.copy(e.up),this.position.copy(e.position),this.rotation.order=e.rotation.order,this.quaternion.copy(e.quaternion),this.scale.copy(e.scale),this.pivot=e.pivot===null?null:e.pivot.clone(),this.matrix.copy(e.matrix),this.matrixWorld.copy(e.matrixWorld),this.matrixAutoUpdate=e.matrixAutoUpdate,this.matrixWorldAutoUpdate=e.matrixWorldAutoUpdate,this.matrixWorldNeedsUpdate=e.matrixWorldNeedsUpdate,this.layers.mask=e.layers.mask,this.visible=e.visible,this.castShadow=e.castShadow,this.receiveShadow=e.receiveShadow,this.frustumCulled=e.frustumCulled,this.renderOrder=e.renderOrder,this.static=e.static,this.animations=e.animations.slice(),this.userData=JSON.parse(JSON.stringify(e.userData)),t===!0)for(let t=0;t<e.children.length;t++){let n=e.children[t];this.add(n.clone())}return this}dispose(){this.dispatchEvent({type:`dispose`})}};At.DEFAULT_UP=new W(0,1,0),At.DEFAULT_MATRIX_AUTO_UPDATE=!0,At.DEFAULT_MATRIX_WORLD_AUTO_UPDATE=!0;var jt=class extends At{constructor(){super(),this.isGroup=!0,this.type=`Group`}},Mt={type:`move`},Nt=class{constructor(){this._targetRay=null,this._grip=null,this._hand=null}getHandSpace(){return this._hand===null&&(this._hand=new jt,this._hand.matrixAutoUpdate=!1,this._hand.visible=!1,this._hand.joints={},this._hand.inputState={pinching:!1}),this._hand}getTargetRaySpace(){return this._targetRay===null&&(this._targetRay=new jt,this._targetRay.matrixAutoUpdate=!1,this._targetRay.visible=!1,this._targetRay.hasLinearVelocity=!1,this._targetRay.linearVelocity=new W,this._targetRay.hasAngularVelocity=!1,this._targetRay.angularVelocity=new W),this._targetRay}getGripSpace(){return this._grip===null&&(this._grip=new jt,this._grip.matrixAutoUpdate=!1,this._grip.visible=!1,this._grip.hasLinearVelocity=!1,this._grip.linearVelocity=new W,this._grip.hasAngularVelocity=!1,this._grip.angularVelocity=new W,this._grip.eventsEnabled=!1),this._grip}dispatchEvent(e){return this._targetRay!==null&&this._targetRay.dispatchEvent(e),this._grip!==null&&this._grip.dispatchEvent(e),this._hand!==null&&this._hand.dispatchEvent(e),this}connect(e){if(e&&e.hand){let t=this._hand;if(t)for(let n of e.hand.values())this._getHandJoint(t,n)}return this.dispatchEvent({type:`connected`,data:e}),this}disconnect(e){return this.dispatchEvent({type:`disconnected`,data:e}),this._targetRay!==null&&(this._targetRay.visible=!1),this._grip!==null&&(this._grip.visible=!1),this._hand!==null&&(this._hand.visible=!1),this}update(e,t,n){let r=null,i=null,a=null,o=this._targetRay,s=this._grip,c=this._hand;if(e&&t.session.visibilityState!==`visible-blurred`){if(c&&e.hand){a=!0;for(let r of e.hand.values()){let e=t.getJointPose(r,n),i=this._getHandJoint(c,r);e!==null&&(i.matrix.fromArray(e.transform.matrix),i.matrix.decompose(i.position,i.quaternion,i.scale),i.matrixWorldNeedsUpdate=!0,i.jointRadius=e.radius),i.visible=e!==null}let r=c.joints[`index-finger-tip`],i=c.joints[`thumb-tip`],o=r.position.distanceTo(i.position);c.inputState.pinching&&o>.025?(c.inputState.pinching=!1,this.dispatchEvent({type:`pinchend`,handedness:e.handedness,target:this})):!c.inputState.pinching&&o<=.015&&(c.inputState.pinching=!0,this.dispatchEvent({type:`pinchstart`,handedness:e.handedness,target:this}))}else s!==null&&e.gripSpace&&(i=t.getPose(e.gripSpace,n),i!==null&&(s.matrix.fromArray(i.transform.matrix),s.matrix.decompose(s.position,s.quaternion,s.scale),s.matrixWorldNeedsUpdate=!0,i.linearVelocity?(s.hasLinearVelocity=!0,s.linearVelocity.copy(i.linearVelocity)):s.hasLinearVelocity=!1,i.angularVelocity?(s.hasAngularVelocity=!0,s.angularVelocity.copy(i.angularVelocity)):s.hasAngularVelocity=!1,s.eventsEnabled&&s.dispatchEvent({type:`gripUpdated`,data:e,target:this})));o!==null&&(r=t.getPose(e.targetRaySpace,n),r===null&&i!==null&&(r=i),r!==null&&(o.matrix.fromArray(r.transform.matrix),o.matrix.decompose(o.position,o.quaternion,o.scale),o.matrixWorldNeedsUpdate=!0,r.linearVelocity?(o.hasLinearVelocity=!0,o.linearVelocity.copy(r.linearVelocity)):o.hasLinearVelocity=!1,r.angularVelocity?(o.hasAngularVelocity=!0,o.angularVelocity.copy(r.angularVelocity)):o.hasAngularVelocity=!1,this.dispatchEvent(Mt)))}return o!==null&&(o.visible=r!==null),s!==null&&(s.visible=i!==null),c!==null&&(c.visible=a!==null),this}_getHandJoint(e,t){if(e.joints[t.jointName]===void 0){let n=new jt;n.matrixAutoUpdate=!1,n.visible=!1,e.joints[t.jointName]=n,e.add(n)}return e.joints[t.jointName]}},Pt={aliceblue:0xf0f8ff,antiquewhite:0xfaebd7,aqua:65535,aquamarine:8388564,azure:0xf0ffff,beige:0xf5f5dc,bisque:0xffe4c4,black:0,blanchedalmond:0xffebcd,blue:255,blueviolet:9055202,brown:0xa52a2a,burlywood:0xdeb887,cadetblue:6266528,chartreuse:8388352,chocolate:0xd2691e,coral:0xff7f50,cornflowerblue:6591981,cornsilk:0xfff8dc,crimson:0xdc143c,cyan:65535,darkblue:139,darkcyan:35723,darkgoldenrod:0xb8860b,darkgray:0xa9a9a9,darkgreen:25600,darkgrey:0xa9a9a9,darkkhaki:0xbdb76b,darkmagenta:9109643,darkolivegreen:5597999,darkorange:0xff8c00,darkorchid:0x9932cc,darkred:9109504,darksalmon:0xe9967a,darkseagreen:9419919,darkslateblue:4734347,darkslategray:3100495,darkslategrey:3100495,darkturquoise:52945,darkviolet:9699539,deeppink:0xff1493,deepskyblue:49151,dimgray:6908265,dimgrey:6908265,dodgerblue:2003199,firebrick:0xb22222,floralwhite:0xfffaf0,forestgreen:2263842,fuchsia:0xff00ff,gainsboro:0xdcdcdc,ghostwhite:0xf8f8ff,gold:0xffd700,goldenrod:0xdaa520,gray:8421504,green:32768,greenyellow:0xadff2f,grey:8421504,honeydew:0xf0fff0,hotpink:0xff69b4,indianred:0xcd5c5c,indigo:4915330,ivory:0xfffff0,khaki:0xf0e68c,lavender:0xe6e6fa,lavenderblush:0xfff0f5,lawngreen:8190976,lemonchiffon:0xfffacd,lightblue:0xadd8e6,lightcoral:0xf08080,lightcyan:0xe0ffff,lightgoldenrodyellow:0xfafad2,lightgray:0xd3d3d3,lightgreen:9498256,lightgrey:0xd3d3d3,lightpink:0xffb6c1,lightsalmon:0xffa07a,lightseagreen:2142890,lightskyblue:8900346,lightslategray:7833753,lightslategrey:7833753,lightsteelblue:0xb0c4de,lightyellow:0xffffe0,lime:65280,limegreen:3329330,linen:0xfaf0e6,magenta:0xff00ff,maroon:8388608,mediumaquamarine:6737322,mediumblue:205,mediumorchid:0xba55d3,mediumpurple:9662683,mediumseagreen:3978097,mediumslateblue:8087790,mediumspringgreen:64154,mediumturquoise:4772300,mediumvioletred:0xc71585,midnightblue:1644912,mintcream:0xf5fffa,mistyrose:0xffe4e1,moccasin:0xffe4b5,navajowhite:0xffdead,navy:128,oldlace:0xfdf5e6,olive:8421376,olivedrab:7048739,orange:0xffa500,orangered:0xff4500,orchid:0xda70d6,palegoldenrod:0xeee8aa,palegreen:0x98fb98,paleturquoise:0xafeeee,palevioletred:0xdb7093,papayawhip:0xffefd5,peachpuff:0xffdab9,peru:0xcd853f,pink:0xffc0cb,plum:0xdda0dd,powderblue:0xb0e0e6,purple:8388736,rebeccapurple:6697881,red:0xff0000,rosybrown:0xbc8f8f,royalblue:4286945,saddlebrown:9127187,salmon:0xfa8072,sandybrown:0xf4a460,seagreen:3050327,seashell:0xfff5ee,sienna:0xa0522d,silver:0xc0c0c0,skyblue:8900331,slateblue:6970061,slategray:7372944,slategrey:7372944,snow:0xfffafa,springgreen:65407,steelblue:4620980,tan:0xd2b48c,teal:32896,thistle:0xd8bfd8,tomato:0xff6347,turquoise:4251856,violet:0xee82ee,wheat:0xf5deb3,white:0xffffff,whitesmoke:0xf5f5f5,yellow:0xffff00,yellowgreen:0x9acd32},Ft={h:0,s:0,l:0},It={h:0,s:0,l:0};function Lt(e,t,n){return n<0&&(n+=1),n>1&&--n,n<1/6?e+(t-e)*6*n:n<.5?t:n<2/3?e+(t-e)*6*(2/3-n):e}var q=class{constructor(e,t,n){return this.isColor=!0,this.r=1,this.g=1,this.b=1,this.set(e,t,n)}set(e,t,n){if(t===void 0&&n===void 0){let t=e;t&&t.isColor?this.copy(t):typeof t==`number`?this.setHex(t):typeof t==`string`&&this.setStyle(t)}else this.setRGB(e,t,n);return this}setScalar(e){return this.r=e,this.g=e,this.b=e,this}setHex(e,t=k){return e=Math.floor(e),this.r=(e>>16&255)/255,this.g=(e>>8&255)/255,this.b=(e&255)/255,He.colorSpaceToWorking(this,t),this}setRGB(e,t,n,r=He.workingColorSpace){return this.r=e,this.g=t,this.b=n,He.colorSpaceToWorking(this,r),this}setHSL(e,t,n,r=He.workingColorSpace){if(e=me(e,1),t=V(t,0,1),n=V(n,0,1),t===0)this.r=this.g=this.b=n;else{let r=n<=.5?n*(1+t):n+t-n*t,i=2*n-r;this.r=Lt(i,r,e+1/3),this.g=Lt(i,r,e),this.b=Lt(i,r,e-1/3)}return He.colorSpaceToWorking(this,r),this}setStyle(e,t=k){function n(t){t!==void 0&&parseFloat(t)<1&&L(`Color: Alpha component of `+e+` will be ignored.`)}let r;if(r=/^(\w+)\(([^\)]*)\)/.exec(e)){let i,a=r[1],o=r[2];switch(a){case`rgb`:case`rgba`:if(i=/^\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*(\d+(?:\.\d+)?|\.\d+)\s*)?$/.exec(o))return n(i[4]),this.setRGB(Math.min(255,parseInt(i[1],10))/255,Math.min(255,parseInt(i[2],10))/255,Math.min(255,parseInt(i[3],10))/255,t);if(i=/^\s*(\d+(?:\.\d+)?|\.\d+)\%\s*,\s*(\d+(?:\.\d+)?|\.\d+)\%\s*,\s*(\d+(?:\.\d+)?|\.\d+)\%\s*(?:,\s*(\d+(?:\.\d+)?|\.\d+)\s*)?$/.exec(o))return n(i[4]),this.setRGB(Math.min(100,parseFloat(i[1]))/100,Math.min(100,parseFloat(i[2]))/100,Math.min(100,parseFloat(i[3]))/100,t);break;case`hsl`:case`hsla`:if(i=/^\s*([+-]?(?:\d+(?:\.\d+)?|\.\d+))\s*,\s*(\d+(?:\.\d+)?|\.\d+)\%\s*,\s*(\d+(?:\.\d+)?|\.\d+)\%\s*(?:,\s*(\d+(?:\.\d+)?|\.\d+)\s*)?$/.exec(o))return n(i[4]),this.setHSL(parseFloat(i[1])/360,parseFloat(i[2])/100,parseFloat(i[3])/100,t);break;default:L(`Color: Unknown color model `+e)}}else if(r=/^\#([A-Fa-f\d]+)$/.exec(e)){let n=r[1],i=n.length;if(i===3)return this.setRGB(parseInt(n.charAt(0),16)/15,parseInt(n.charAt(1),16)/15,parseInt(n.charAt(2),16)/15,t);if(i===6)return this.setHex(parseInt(n,16),t);L(`Color: Invalid hex color `+e)}else if(e&&e.length>0)return this.setColorName(e,t);return this}setColorName(e,t=k){let n=Pt[e.toLowerCase()];return n===void 0?L(`Color: Unknown color `+e):this.setHex(n,t),this}clone(){return new this.constructor(this.r,this.g,this.b)}copy(e){return this.r=e.r,this.g=e.g,this.b=e.b,this}copySRGBToLinear(e){return this.r=Ue(e.r),this.g=Ue(e.g),this.b=Ue(e.b),this}copyLinearToSRGB(e){return this.r=We(e.r),this.g=We(e.g),this.b=We(e.b),this}convertSRGBToLinear(){return this.copySRGBToLinear(this),this}convertLinearToSRGB(){return this.copyLinearToSRGB(this),this}getHex(e=k){return He.workingToColorSpace(Rt.copy(this),e),Math.round(V(Rt.r*255,0,255))*65536+Math.round(V(Rt.g*255,0,255))*256+Math.round(V(Rt.b*255,0,255))}getHexString(e=k){return(`000000`+this.getHex(e).toString(16)).slice(-6)}getHSL(e,t=He.workingColorSpace){He.workingToColorSpace(Rt.copy(this),t);let n=Rt.r,r=Rt.g,i=Rt.b,a=Math.max(n,r,i),o=Math.min(n,r,i),s,c,l=(o+a)/2;if(o===a)s=0,c=0;else{let e=a-o;switch(c=l<=.5?e/(a+o):e/(2-a-o),a){case n:s=(r-i)/e+(r<i?6:0);break;case r:s=(i-n)/e+2;break;case i:s=(n-r)/e+4}s/=6}return e.h=s,e.s=c,e.l=l,e}getRGB(e,t=He.workingColorSpace){return He.workingToColorSpace(Rt.copy(this),t),e.r=Rt.r,e.g=Rt.g,e.b=Rt.b,e}getStyle(e=k){He.workingToColorSpace(Rt.copy(this),e);let t=Rt.r,n=Rt.g,r=Rt.b;return e===`srgb`?`rgb(${Math.round(t*255)},${Math.round(n*255)},${Math.round(r*255)})`:`color(${e} ${t.toFixed(3)} ${n.toFixed(3)} ${r.toFixed(3)})`}offsetHSL(e,t,n){return this.getHSL(Ft),this.setHSL(Ft.h+e,Ft.s+t,Ft.l+n)}add(e){return this.r+=e.r,this.g+=e.g,this.b+=e.b,this}addColors(e,t){return this.r=e.r+t.r,this.g=e.g+t.g,this.b=e.b+t.b,this}addScalar(e){return this.r+=e,this.g+=e,this.b+=e,this}sub(e){return this.r=Math.max(0,this.r-e.r),this.g=Math.max(0,this.g-e.g),this.b=Math.max(0,this.b-e.b),this}multiply(e){return this.r*=e.r,this.g*=e.g,this.b*=e.b,this}multiplyScalar(e){return this.r*=e,this.g*=e,this.b*=e,this}lerp(e,t){return this.r+=(e.r-this.r)*t,this.g+=(e.g-this.g)*t,this.b+=(e.b-this.b)*t,this}lerpColors(e,t,n){return this.r=e.r+(t.r-e.r)*n,this.g=e.g+(t.g-e.g)*n,this.b=e.b+(t.b-e.b)*n,this}lerpHSL(e,t){this.getHSL(Ft),e.getHSL(It);let n=_e(Ft.h,It.h,t),r=_e(Ft.s,It.s,t),i=_e(Ft.l,It.l,t);return this.setHSL(n,r,i),this}setFromVector3(e){return this.r=e.x,this.g=e.y,this.b=e.z,this}applyMatrix3(e){let t=this.r,n=this.g,r=this.b,i=e.elements;return this.r=i[0]*t+i[3]*n+i[6]*r,this.g=i[1]*t+i[4]*n+i[7]*r,this.b=i[2]*t+i[5]*n+i[8]*r,this}equals(e){return e.r===this.r&&e.g===this.g&&e.b===this.b}fromArray(e,t=0){return this.r=e[t],this.g=e[t+1],this.b=e[t+2],this}toArray(e=[],t=0){return e[t]=this.r,e[t+1]=this.g,e[t+2]=this.b,e}fromBufferAttribute(e,t){return this.r=e.getX(t),this.g=e.getY(t),this.b=e.getZ(t),this}toJSON(){return this.getHex()}*[Symbol.iterator](){yield this.r,yield this.g,yield this.b}},Rt=new q;q.NAMES=Pt;var zt=class extends At{constructor(){super(),this.isScene=!0,this.type=`Scene`,this.background=null,this.environment=null,this.fog=null,this.backgroundBlurriness=0,this.backgroundIntensity=1,this.backgroundRotation=new pt,this.environmentIntensity=1,this.environmentRotation=new pt,this.overrideMaterial=null,typeof __THREE_DEVTOOLS__<`u`&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent(`observe`,{detail:this}))}copy(e,t){return super.copy(e,t),this.background=e.background===null?null:e.background.clone(),this.environment=e.environment===null?null:e.environment.clone(),this.fog=e.fog===null?null:e.fog.clone(),this.backgroundBlurriness=e.backgroundBlurriness,this.backgroundIntensity=e.backgroundIntensity,this.backgroundRotation.copy(e.backgroundRotation),this.environmentIntensity=e.environmentIntensity,this.environmentRotation.copy(e.environmentRotation),this.overrideMaterial=e.overrideMaterial===null?null:e.overrideMaterial.clone(),this.matrixAutoUpdate=e.matrixAutoUpdate,this}toJSON(e){let t=super.toJSON(e);return this.fog!==null&&(t.object.fog=this.fog.toJSON()),t.object.backgroundBlurriness=this.backgroundBlurriness,t.object.backgroundIntensity=this.backgroundIntensity,t.object.backgroundRotation=this.backgroundRotation.toArray(),t.object.environmentIntensity=this.environmentIntensity,t.object.environmentRotation=this.environmentRotation.toArray(),t}},Bt=new W,Vt=new W,Ht=new W,Ut=new W,Wt=new W,Gt=new W,Kt=new W,qt=new W,Jt=new W,Yt=new W,Xt=new Qe,Zt=new Qe,Qt=new Qe,$t=class e{constructor(e=new W,t=new W,n=new W){this.a=e,this.b=t,this.c=n}static getNormal(e,t,n,r){r.subVectors(n,t),Bt.subVectors(e,t),r.cross(Bt);let i=r.lengthSq();return i>0?r.multiplyScalar(1/Math.sqrt(i)):r.set(0,0,0)}static getBarycoord(e,t,n,r,i){Bt.subVectors(r,t),Vt.subVectors(n,t),Ht.subVectors(e,t);let a=Bt.dot(Bt),o=Bt.dot(Vt),s=Bt.dot(Ht),c=Vt.dot(Vt),l=Vt.dot(Ht),u=a*c-o*o;if(u===0)return i.set(0,0,0),null;let d=1/u,f=(c*s-o*l)*d,p=(a*l-o*s)*d;return i.set(1-f-p,p,f)}static containsPoint(e,t,n,r){return this.getBarycoord(e,t,n,r,Ut)!==null&&Ut.x>=0&&Ut.y>=0&&Ut.x+Ut.y<=1}static getInterpolation(e,t,n,r,i,a,o,s){return this.getBarycoord(e,t,n,r,Ut)===null?(s.x=0,s.y=0,`z`in s&&(s.z=0),`w`in s&&(s.w=0),null):(s.setScalar(0),s.addScaledVector(i,Ut.x),s.addScaledVector(a,Ut.y),s.addScaledVector(o,Ut.z),s)}static getInterpolatedAttribute(e,t,n,r,i,a){return Xt.setScalar(0),Zt.setScalar(0),Qt.setScalar(0),Xt.fromBufferAttribute(e,t),Zt.fromBufferAttribute(e,n),Qt.fromBufferAttribute(e,r),a.setScalar(0),a.addScaledVector(Xt,i.x),a.addScaledVector(Zt,i.y),a.addScaledVector(Qt,i.z),a}static isFrontFacing(e,t,n,r){return Bt.subVectors(n,t),Vt.subVectors(e,t),Bt.cross(Vt).dot(r)<0}set(e,t,n){return this.a.copy(e),this.b.copy(t),this.c.copy(n),this}setFromPointsAndIndices(e,t,n,r){return this.a.copy(e[t]),this.b.copy(e[n]),this.c.copy(e[r]),this}setFromAttributeAndIndices(e,t,n,r){return this.a.fromBufferAttribute(e,t),this.b.fromBufferAttribute(e,n),this.c.fromBufferAttribute(e,r),this}clone(){return new this.constructor().copy(this)}copy(e){return this.a.copy(e.a),this.b.copy(e.b),this.c.copy(e.c),this}getArea(){return Bt.subVectors(this.c,this.b),Vt.subVectors(this.a,this.b),Bt.cross(Vt).length()*.5}getMidpoint(e){return e.addVectors(this.a,this.b).add(this.c).multiplyScalar(1/3)}getNormal(t){return e.getNormal(this.a,this.b,this.c,t)}getPlane(e){return e.setFromCoplanarPoints(this.a,this.b,this.c)}getBarycoord(t,n){return e.getBarycoord(t,this.a,this.b,this.c,n)}getInterpolation(t,n,r,i,a){return e.getInterpolation(t,this.a,this.b,this.c,n,r,i,a)}containsPoint(t){return e.containsPoint(t,this.a,this.b,this.c)}isFrontFacing(t){return e.isFrontFacing(this.a,this.b,this.c,t)}intersectsBox(e){return e.intersectsTriangle(this)}closestPointToPoint(e,t){let n=this.a,r=this.b,i=this.c,a,o;Wt.subVectors(r,n),Gt.subVectors(i,n),qt.subVectors(e,n);let s=Wt.dot(qt),c=Gt.dot(qt);if(s<=0&&c<=0)return t.copy(n);Jt.subVectors(e,r);let l=Wt.dot(Jt),u=Gt.dot(Jt);if(l>=0&&u<=l)return t.copy(r);let d=s*u-l*c;if(d<=0&&s>=0&&l<=0&&s-l>0)return a=s/(s-l),t.copy(n).addScaledVector(Wt,a);Yt.subVectors(e,i);let f=Wt.dot(Yt),p=Gt.dot(Yt);if(p>=0&&f<=p)return t.copy(i);let m=f*c-s*p;if(m<=0&&c>=0&&p<=0)return o=c/(c-p),t.copy(n).addScaledVector(Gt,o);let h=l*p-f*u;if(h<=0&&u-l>=0&&f-p>=0)return Kt.subVectors(i,r),o=(u-l)/(u-l+(f-p)),t.copy(r).addScaledVector(Kt,o);let g=1/(h+m+d);return a=m*g,o=d*g,t.copy(n).addScaledVector(Wt,a).addScaledVector(Gt,o)}equals(e){return e.a.equals(this.a)&&e.b.equals(this.b)&&e.c.equals(this.c)}},en=class{constructor(e=new W(1/0,1/0,1/0),t=new W(-1/0,-1/0,-1/0)){this.isBox3=!0,this.min=e,this.max=t}set(e,t){return this.min.copy(e),this.max.copy(t),this}setFromArray(e){this.makeEmpty();for(let t=0,n=e.length;t<n;t+=3)this.expandByPoint(nn.fromArray(e,t));return this}setFromBufferAttribute(e){this.makeEmpty();for(let t=0,n=e.count;t<n;t++)this.expandByPoint(nn.fromBufferAttribute(e,t));return this}setFromPoints(e){this.makeEmpty();for(let t=0,n=e.length;t<n;t++)this.expandByPoint(e[t]);return this}setFromCenterAndSize(e,t){let n=nn.copy(t).multiplyScalar(.5);return this.min.copy(e).sub(n),this.max.copy(e).add(n),this}setFromObject(e,t=!1){return this.makeEmpty(),this.expandByObject(e,t)}clone(){return new this.constructor().copy(this)}copy(e){return this.min.copy(e.min),this.max.copy(e.max),this}makeEmpty(){return this.min.x=this.min.y=this.min.z=1/0,this.max.x=this.max.y=this.max.z=-1/0,this}isEmpty(){return this.max.x<this.min.x||this.max.y<this.min.y||this.max.z<this.min.z}getCenter(e){return this.isEmpty()?e.set(0,0,0):e.addVectors(this.min,this.max).multiplyScalar(.5)}getSize(e){return this.isEmpty()?e.set(0,0,0):e.subVectors(this.max,this.min)}expandByPoint(e){return this.min.min(e),this.max.max(e),this}expandByVector(e){return this.min.sub(e),this.max.add(e),this}expandByScalar(e){return this.min.addScalar(-e),this.max.addScalar(e),this}expandByObject(e,t=!1){e.updateWorldMatrix(!1,!1);let n=e.geometry;if(n!==void 0){let r=n.getAttribute(`position`);if(t===!0&&r!==void 0&&e.isInstancedMesh!==!0&&e.isBatchedMesh!==!0)for(let t=0,n=r.count;t<n;t++)e.isMesh===!0?e.getVertexPosition(t,nn):nn.fromBufferAttribute(r,t),nn.applyMatrix4(e.matrixWorld),this.expandByPoint(nn);else e.boundingBox===void 0?(n.boundingBox===null&&n.computeBoundingBox(),rn.copy(n.boundingBox)):(e.boundingBox===null&&e.computeBoundingBox(),rn.copy(e.boundingBox)),rn.applyMatrix4(e.matrixWorld),this.union(rn)}let r=e.children;for(let e=0,n=r.length;e<n;e++)this.expandByObject(r[e],t);return this}containsPoint(e){return e.x>=this.min.x&&e.x<=this.max.x&&e.y>=this.min.y&&e.y<=this.max.y&&e.z>=this.min.z&&e.z<=this.max.z}containsBox(e){return this.min.x<=e.min.x&&e.max.x<=this.max.x&&this.min.y<=e.min.y&&e.max.y<=this.max.y&&this.min.z<=e.min.z&&e.max.z<=this.max.z}getParameter(e,t){return t.set((e.x-this.min.x)/(this.max.x-this.min.x),(e.y-this.min.y)/(this.max.y-this.min.y),(e.z-this.min.z)/(this.max.z-this.min.z))}intersectsBox(e){return e.max.x>=this.min.x&&e.min.x<=this.max.x&&e.max.y>=this.min.y&&e.min.y<=this.max.y&&e.max.z>=this.min.z&&e.min.z<=this.max.z}intersectsSphere(e){return this.clampPoint(e.center,nn),nn.distanceToSquared(e.center)<=e.radius*e.radius}intersectsPlane(e){let t,n;return e.normal.x>0?(t=e.normal.x*this.min.x,n=e.normal.x*this.max.x):(t=e.normal.x*this.max.x,n=e.normal.x*this.min.x),e.normal.y>0?(t+=e.normal.y*this.min.y,n+=e.normal.y*this.max.y):(t+=e.normal.y*this.max.y,n+=e.normal.y*this.min.y),e.normal.z>0?(t+=e.normal.z*this.min.z,n+=e.normal.z*this.max.z):(t+=e.normal.z*this.max.z,n+=e.normal.z*this.min.z),t<=-e.constant&&n>=-e.constant}intersectsTriangle(e){if(this.isEmpty())return!1;this.getCenter(dn),fn.subVectors(this.max,dn),an.subVectors(e.a,dn),on.subVectors(e.b,dn),sn.subVectors(e.c,dn),cn.subVectors(on,an),ln.subVectors(sn,on),un.subVectors(an,sn);let t=[0,-cn.z,cn.y,0,-ln.z,ln.y,0,-un.z,un.y,cn.z,0,-cn.x,ln.z,0,-ln.x,un.z,0,-un.x,-cn.y,cn.x,0,-ln.y,ln.x,0,-un.y,un.x,0];return!hn(t,an,on,sn,fn)||(t=[1,0,0,0,1,0,0,0,1],!hn(t,an,on,sn,fn))?!1:(pn.crossVectors(cn,ln),t=[pn.x,pn.y,pn.z],hn(t,an,on,sn,fn))}clampPoint(e,t){return t.copy(e).clamp(this.min,this.max)}distanceToPoint(e){return this.clampPoint(e,nn).distanceTo(e)}getBoundingSphere(e){return this.isEmpty()?e.makeEmpty():(this.getCenter(e.center),e.radius=this.getSize(nn).length()*.5),e}intersect(e){return this.min.max(e.min),this.max.min(e.max),this.isEmpty()&&this.makeEmpty(),this}union(e){return this.min.min(e.min),this.max.max(e.max),this}applyMatrix4(e){return this.isEmpty()||(tn[0].set(this.min.x,this.min.y,this.min.z).applyMatrix4(e),tn[1].set(this.min.x,this.min.y,this.max.z).applyMatrix4(e),tn[2].set(this.min.x,this.max.y,this.min.z).applyMatrix4(e),tn[3].set(this.min.x,this.max.y,this.max.z).applyMatrix4(e),tn[4].set(this.max.x,this.min.y,this.min.z).applyMatrix4(e),tn[5].set(this.max.x,this.min.y,this.max.z).applyMatrix4(e),tn[6].set(this.max.x,this.max.y,this.min.z).applyMatrix4(e),tn[7].set(this.max.x,this.max.y,this.max.z).applyMatrix4(e),this.setFromPoints(tn)),this}translate(e){return this.min.add(e),this.max.add(e),this}equals(e){return e.min.equals(this.min)&&e.max.equals(this.max)}toJSON(){return{min:this.min.toArray(),max:this.max.toArray()}}fromJSON(e){return this.min.fromArray(e.min),this.max.fromArray(e.max),this}},tn=[new W,new W,new W,new W,new W,new W,new W,new W],nn=new W,rn=new en,an=new W,on=new W,sn=new W,cn=new W,ln=new W,un=new W,dn=new W,fn=new W,pn=new W,mn=new W;function hn(e,t,n,r,i){for(let a=0,o=e.length-3;a<=o;a+=3){mn.fromArray(e,a);let o=i.x*Math.abs(mn.x)+i.y*Math.abs(mn.y)+i.z*Math.abs(mn.z),s=t.dot(mn),c=n.dot(mn),l=r.dot(mn);if(Math.max(-Math.max(s,c,l),Math.min(s,c,l))>o)return!1}return!0}var gn=new W,_n=new U,vn=0,yn=class extends B{constructor(e,t,n=!1){if(super(),Array.isArray(e))throw TypeError(`THREE.BufferAttribute: array should be a Typed Array.`);this.isBufferAttribute=!0,Object.defineProperty(this,"id",{value:vn++}),this.name=``,this.array=e,this.itemSize=t,this.count=e===void 0?0:e.length/t,this.normalized=n,this.usage=P,this.updateRanges=[],this.gpuType=l,this.version=0,this._normalizationScale=e===void 0?void 0:Me(e)}onUploadCallback(){}set needsUpdate(e){e===!0&&this.version++}setUsage(e){return this.usage=e,this}addUpdateRange(e,t){this.updateRanges.push({start:e,count:t})}clearUpdateRanges(){this.updateRanges.length=0}copy(e){return this.name=e.name,this.array=new e.array.constructor(e.array),this.itemSize=e.itemSize,this.count=e.count,this.normalized=e.normalized,this.usage=e.usage,this.gpuType=e.gpuType,this._normalizationScale=e._normalizationScale,this}copyAt(e,t,n){e*=this.itemSize,n*=t.itemSize;for(let r=0,i=this.itemSize;r<i;r++)this.array[e+r]=t.array[n+r];return this}copyArray(e){return this.array.set(e),this}applyMatrix3(e){if(this.itemSize===2)for(let t=0,n=this.count;t<n;t++)_n.fromBufferAttribute(this,t),_n.applyMatrix3(e),this.setXY(t,_n.x,_n.y);else if(this.itemSize===3)for(let t=0,n=this.count;t<n;t++)gn.fromBufferAttribute(this,t),gn.applyMatrix3(e),this.setXYZ(t,gn.x,gn.y,gn.z);return this}applyMatrix4(e){for(let t=0,n=this.count;t<n;t++)gn.fromBufferAttribute(this,t),gn.applyMatrix4(e),this.setXYZ(t,gn.x,gn.y,gn.z);return this}applyNormalMatrix(e){for(let t=0,n=this.count;t<n;t++)gn.fromBufferAttribute(this,t),gn.applyNormalMatrix(e),this.setXYZ(t,gn.x,gn.y,gn.z);return this}transformDirection(e){for(let t=0,n=this.count;t<n;t++)gn.fromBufferAttribute(this,t),gn.transformDirection(e),this.setXYZ(t,gn.x,gn.y,gn.z);return this}set(e,t=0){return this.array.set(e,t),this}getComponent(e,t){let n=this.array[e*this.itemSize+t];return this.normalized&&(n=this._denormalize(n)),n}setComponent(e,t,n){return this.normalized&&(n=this._normalize(n)),this.array[e*this.itemSize+t]=n,this}getX(e){let t=this.array[e*this.itemSize];return this.normalized&&(t=this._denormalize(t)),t}setX(e,t){return this.normalized&&(t=this._normalize(t)),this.array[e*this.itemSize]=t,this}getY(e){let t=this.array[e*this.itemSize+1];return this.normalized&&(t=this._denormalize(t)),t}setY(e,t){return this.normalized&&(t=this._normalize(t)),this.array[e*this.itemSize+1]=t,this}getZ(e){let t=this.array[e*this.itemSize+2];return this.normalized&&(t=this._denormalize(t)),t}setZ(e,t){return this.normalized&&(t=this._normalize(t)),this.array[e*this.itemSize+2]=t,this}getW(e){let t=this.array[e*this.itemSize+3];return this.normalized&&(t=this._denormalize(t)),t}setW(e,t){return this.normalized&&(t=this._normalize(t)),this.array[e*this.itemSize+3]=t,this}setXY(e,t,n){return e*=this.itemSize,this.normalized&&(t=this._normalize(t),n=this._normalize(n)),this.array[e+0]=t,this.array[e+1]=n,this}setXYZ(e,t,n,r){return e*=this.itemSize,this.normalized&&(t=this._normalize(t),n=this._normalize(n),r=this._normalize(r)),this.array[e+0]=t,this.array[e+1]=n,this.array[e+2]=r,this}setXYZW(e,t,n,r,i){return e*=this.itemSize,this.normalized&&(t=this._normalize(t),n=this._normalize(n),r=this._normalize(r),i=this._normalize(i)),this.array[e+0]=t,this.array[e+1]=n,this.array[e+2]=r,this.array[e+3]=i,this}onUpload(e){return this.onUploadCallback=e,this}clone(){return new this.constructor(this.array,this.itemSize).copy(this)}toJSON(){let e={itemSize:this.itemSize,type:this.array.constructor.name,array:Array.from(this.array),normalized:this.normalized};return e.name=this.name,e.usage=this.usage,e.gpuType=this.gpuType,e}dispose(){this.dispatchEvent({type:`dispose`})}_denormalize(e){let t=this._normalizationScale;return t===void 0?Ne(e,this.array):Math.max(e/t,-1)}_normalize(e){let t=this._normalizationScale;return t===void 0?Pe(e,this.array):Math.round(e*t)}},bn=class extends yn{constructor(e,t,n){super(new Uint16Array(e),t,n)}},xn=class extends yn{constructor(e,t,n){super(new Uint32Array(e),t,n)}},Sn=class extends yn{constructor(e,t,n){super(new Float32Array(e),t,n)}},Cn=new en,wn=new W,Tn=new W,En=class{constructor(e=new W,t=-1){this.isSphere=!0,this.center=e,this.radius=t}set(e,t){return this.center.copy(e),this.radius=t,this}setFromPoints(e,t){let n=this.center;t===void 0?Cn.setFromPoints(e).getCenter(n):n.copy(t);let r=0;for(let t=0,i=e.length;t<i;t++)r=Math.max(r,n.distanceToSquared(e[t]));return this.radius=Math.sqrt(r),this}copy(e){return this.center.copy(e.center),this.radius=e.radius,this}isEmpty(){return this.radius<0}makeEmpty(){return this.center.set(0,0,0),this.radius=-1,this}containsPoint(e){return e.distanceToSquared(this.center)<=this.radius*this.radius}distanceToPoint(e){return e.distanceTo(this.center)-this.radius}intersectsSphere(e){let t=this.radius+e.radius;return e.center.distanceToSquared(this.center)<=t*t}intersectsBox(e){return e.intersectsSphere(this)}intersectsPlane(e){return Math.abs(e.distanceToPoint(this.center))<=this.radius}clampPoint(e,t){let n=this.center.distanceToSquared(e);return t.copy(e),n>this.radius*this.radius&&(t.sub(this.center).normalize(),t.multiplyScalar(this.radius).add(this.center)),t}getBoundingBox(e){return this.isEmpty()?(e.makeEmpty(),e):(e.set(this.center,this.center),e.expandByScalar(this.radius),e)}applyMatrix4(e){return this.center.applyMatrix4(e),this.radius*=e.getMaxScaleOnAxis(),this}translate(e){return this.center.add(e),this}expandByPoint(e){if(this.isEmpty())return this.center.copy(e),this.radius=0,this;wn.subVectors(e,this.center);let t=wn.lengthSq();if(t>this.radius*this.radius){let e=Math.sqrt(t),n=(e-this.radius)*.5;this.center.addScaledVector(wn,n/e),this.radius+=n}return this}union(e){return e.isEmpty()?this:this.isEmpty()?(this.copy(e),this):(this.center.equals(e.center)===!0?this.radius=Math.max(this.radius,e.radius):(Tn.subVectors(e.center,this.center).setLength(e.radius),this.expandByPoint(wn.copy(e.center).add(Tn)),this.expandByPoint(wn.copy(e.center).sub(Tn))),this)}equals(e){return e.center.equals(this.center)&&e.radius===this.radius}clone(){return new this.constructor().copy(this)}toJSON(){return{radius:this.radius,center:this.center.toArray()}}fromJSON(e){return this.radius=e.radius,this.center.fromArray(e.center),this}},Dn=0,On=new rt,kn=new At,An=new W,jn=new en,Mn=new en,Nn=new W,Pn=class e extends B{constructor(){super(),this.isBufferGeometry=!0,Object.defineProperty(this,"id",{value:Dn++}),this.uuid=pe(),this.name=``,this.type=`BufferGeometry`,this.index=null,this.indirect=null,this.indirectOffset=0,this.attributes={},this.morphAttributes={},this.morphTargetsRelative=!1,this.groups=[],this.boundingBox=null,this.boundingSphere=null,this.drawRange={start:0,count:1/0},this.userData={},this._transformed=!1}getIndex(){return this.index}setIndex(e){return this.index=Array.isArray(e)?new(ne(e)?xn:bn)(e,1):e,this}setIndirect(e,t=0){return this.indirect=e,this.indirectOffset=t,this}getIndirect(){return this.indirect}getAttribute(e){return this.attributes[e]}setAttribute(e,t){return this.attributes[e]=t,this}deleteAttribute(e){return delete this.attributes[e],this}hasAttribute(e){return this.attributes[e]!==void 0}addGroup(e,t,n=0){this.groups.push({start:e,count:t,materialIndex:n})}clearGroups(){this.groups=[]}setDrawRange(e,t){this.drawRange.start=e,this.drawRange.count=t}applyMatrix4(e){let t=this.attributes.position;t!==void 0&&(t.applyMatrix4(e),t.needsUpdate=!0);let n=this.attributes.normal;if(n!==void 0){let t=new Re().getNormalMatrix(e);n.applyNormalMatrix(t),n.needsUpdate=!0}let r=this.attributes.tangent;return r!==void 0&&(r.transformDirection(e),r.needsUpdate=!0),this.boundingBox!==null&&this.computeBoundingBox(),this.boundingSphere!==null&&this.computeBoundingSphere(),this._transformed=!0,this}applyQuaternion(e){return On.makeRotationFromQuaternion(e),this.applyMatrix4(On),this}rotateX(e){return On.makeRotationX(e),this.applyMatrix4(On),this}rotateY(e){return On.makeRotationY(e),this.applyMatrix4(On),this}rotateZ(e){return On.makeRotationZ(e),this.applyMatrix4(On),this}translate(e,t,n){return On.makeTranslation(e,t,n),this.applyMatrix4(On),this}scale(e,t,n){return On.makeScale(e,t,n),this.applyMatrix4(On),this}lookAt(e){return kn.lookAt(e),kn.updateMatrix(),this.applyMatrix4(kn.matrix),this}center(){return this.computeBoundingBox(),this.boundingBox.getCenter(An).negate(),this.translate(An.x,An.y,An.z),this}setFromPoints(e){let t=this.getAttribute(`position`);if(t===void 0){let t=[];for(let n=0,r=e.length;n<r;n++){let r=e[n];t.push(r.x,r.y,r.z||0)}this.setAttribute(`position`,new Sn(t,3))}else{let n=Math.min(e.length,t.count);for(let r=0;r<n;r++){let n=e[r];t.setXYZ(r,n.x,n.y,n.z||0)}e.length>t.count&&L(`BufferGeometry: Buffer size too small for points data. Use .dispose() and create a new geometry.`),t.needsUpdate=!0}return this}computeBoundingBox(){this.boundingBox===null&&(this.boundingBox=new en);let e=this.attributes.position,t=this.morphAttributes.position;if(e&&e.isGLBufferAttribute)R(`BufferGeometry.computeBoundingBox(): GLBufferAttribute requires a manual bounding box.`,this),this.boundingBox.set(new W(-1/0,-1/0,-1/0),new W(1/0,1/0,1/0));else{if(e!==void 0){if(this.boundingBox.setFromBufferAttribute(e),t)for(let e=0,n=t.length;e<n;e++){let n=t[e];jn.setFromBufferAttribute(n),this.morphTargetsRelative?(Nn.addVectors(this.boundingBox.min,jn.min),this.boundingBox.expandByPoint(Nn),Nn.addVectors(this.boundingBox.max,jn.max),this.boundingBox.expandByPoint(Nn)):(this.boundingBox.expandByPoint(jn.min),this.boundingBox.expandByPoint(jn.max))}}else this.boundingBox.makeEmpty();(isNaN(this.boundingBox.min.x)||isNaN(this.boundingBox.min.y)||isNaN(this.boundingBox.min.z))&&R(`BufferGeometry.computeBoundingBox(): Computed min/max have NaN values. The "position" attribute is likely to have NaN values.`,this)}}computeBoundingSphere(){this.boundingSphere===null&&(this.boundingSphere=new En);let e=this.attributes.position,t=this.morphAttributes.position;if(e&&e.isGLBufferAttribute)R(`BufferGeometry.computeBoundingSphere(): GLBufferAttribute requires a manual bounding sphere.`,this),this.boundingSphere.set(new W,1/0);else if(e){let n=this.boundingSphere.center;if(jn.setFromBufferAttribute(e),t)for(let e=0,n=t.length;e<n;e++){let n=t[e];Mn.setFromBufferAttribute(n),this.morphTargetsRelative?(Nn.addVectors(jn.min,Mn.min),jn.expandByPoint(Nn),Nn.addVectors(jn.max,Mn.max),jn.expandByPoint(Nn)):(jn.expandByPoint(Mn.min),jn.expandByPoint(Mn.max))}jn.getCenter(n);let r=0;for(let t=0,i=e.count;t<i;t++)Nn.fromBufferAttribute(e,t),r=Math.max(r,n.distanceToSquared(Nn));if(t)for(let i=0,a=t.length;i<a;i++){let a=t[i],o=this.morphTargetsRelative;for(let t=0,i=a.count;t<i;t++)Nn.fromBufferAttribute(a,t),o&&(An.fromBufferAttribute(e,t),Nn.add(An)),r=Math.max(r,n.distanceToSquared(Nn))}this.boundingSphere.radius=Math.sqrt(r),isNaN(this.boundingSphere.radius)&&R(`BufferGeometry.computeBoundingSphere(): Computed radius is NaN. The "position" attribute is likely to have NaN values.`,this)}}computeTangents(){let e=this.index,t=this.attributes;if(e===null||t.position===void 0||t.normal===void 0||t.uv===void 0){R(`BufferGeometry: .computeTangents() failed. Missing required attributes (index, position, normal or uv)`);return}let n=t.position,r=t.normal,i=t.uv,a=this.getAttribute(`tangent`);(a===void 0||a.count!==n.count)&&(a=new yn(new Float32Array(4*n.count),4),this.setAttribute(`tangent`,a));let o=[],s=[],c=new Uint8Array(n.count);for(let e=0;e<n.count;e++)o[e]=new W,s[e]=new W;let l=new W,u=new W,d=new W,f=new U,p=new U,m=new U,h=new W,g=new W;function _(e,t,r){c[e]=c[t]=c[r]=1,l.fromBufferAttribute(n,e),u.fromBufferAttribute(n,t),d.fromBufferAttribute(n,r),f.fromBufferAttribute(i,e),p.fromBufferAttribute(i,t),m.fromBufferAttribute(i,r),u.sub(l),d.sub(l),p.sub(f),m.sub(f);let a=1/(p.x*m.y-m.x*p.y);isFinite(a)&&(h.copy(u).multiplyScalar(m.y).addScaledVector(d,-p.y).multiplyScalar(a),g.copy(d).multiplyScalar(p.x).addScaledVector(u,-m.x).multiplyScalar(a),o[e].add(h),o[t].add(h),o[r].add(h),s[e].add(g),s[t].add(g),s[r].add(g))}let v=this.groups;v.length===0&&(v=[{start:0,count:e.count}]);for(let t=0,n=v.length;t<n;++t){let n=v[t],r=n.start,i=n.count;for(let t=r,n=r+i;t<n;t+=3)_(e.getX(t+0),e.getX(t+1),e.getX(t+2))}let y=new W,b=new W,x=new W,S=new W;function C(e){x.fromBufferAttribute(r,e),S.copy(x);let t=o[e];y.copy(t),y.sub(x.multiplyScalar(x.dot(t))).normalize(),b.crossVectors(S,t);let n=b.dot(s[e])<0?-1:1;a.setXYZW(e,y.x,y.y,y.z,n)}for(let e=0,t=n.count;e<t;++e)c[e]&&C(e);this._transformed=!0}computeVertexNormals(){let e=this.index,t=this.getAttribute(`position`);if(t!==void 0){let n=this.getAttribute(`normal`);if(n===void 0||n.count!==t.count)n=new yn(new Float32Array(t.count*3),3),this.setAttribute(`normal`,n);else for(let e=0,t=n.count;e<t;e++)n.setXYZ(e,0,0,0);let r=new W,i=new W,a=new W,o=new W,s=new W,c=new W,l=new W,u=new W;if(e)for(let d=0,f=e.count;d<f;d+=3){let f=e.getX(d+0),p=e.getX(d+1),m=e.getX(d+2);r.fromBufferAttribute(t,f),i.fromBufferAttribute(t,p),a.fromBufferAttribute(t,m),l.subVectors(a,i),u.subVectors(r,i),l.cross(u),o.fromBufferAttribute(n,f),s.fromBufferAttribute(n,p),c.fromBufferAttribute(n,m),o.add(l),s.add(l),c.add(l),n.setXYZ(f,o.x,o.y,o.z),n.setXYZ(p,s.x,s.y,s.z),n.setXYZ(m,c.x,c.y,c.z)}else for(let e=0,o=t.count;e<o;e+=3)r.fromBufferAttribute(t,e+0),i.fromBufferAttribute(t,e+1),a.fromBufferAttribute(t,e+2),l.subVectors(a,i),u.subVectors(r,i),l.cross(u),n.setXYZ(e+0,l.x,l.y,l.z),n.setXYZ(e+1,l.x,l.y,l.z),n.setXYZ(e+2,l.x,l.y,l.z);this.normalizeNormals(),n.needsUpdate=!0}}normalizeNormals(){let e=this.attributes.normal;for(let t=0,n=e.count;t<n;t++)Nn.fromBufferAttribute(e,t),Nn.normalize(),e.setXYZ(t,Nn.x,Nn.y,Nn.z)}toNonIndexed(){function t(e,t){let n=e.array,r=e.itemSize,i=e.normalized,a=new n.constructor(t.length*r),o=0,s=0;for(let i=0,c=t.length;i<c;i++){o=e.isInterleavedBufferAttribute?t[i]*e.data.stride+e.offset:t[i]*r;for(let e=0;e<r;e++)a[s++]=n[o++]}return new yn(a,r,i)}if(this.index===null)return L(`BufferGeometry.toNonIndexed(): BufferGeometry is already non-indexed.`),this;let n=new e,r=this.index.array,i=this.attributes;for(let e in i){let a=t(i[e],r);n.setAttribute(e,a)}let a=this.morphAttributes;for(let e in a){let i=[],o=a[e];for(let e=0,n=o.length;e<n;e++){let n=t(o[e],r);i.push(n)}n.morphAttributes[e]=i}n.morphTargetsRelative=this.morphTargetsRelative;let o=this.groups;for(let e=0,t=o.length;e<t;e++){let t=o[e];n.addGroup(t.start,t.count,t.materialIndex)}return n}toJSON(){let e={metadata:{version:4.7,type:`BufferGeometry`,generator:`BufferGeometry.toJSON`}};if(e.uuid=this.uuid,e.type=this.parameters!==void 0&&this._transformed===!0?`BufferGeometry`:this.type,e.name=this.name,Object.keys(this.userData).length>0&&(e.userData=this.userData),this.parameters!==void 0&&this._transformed!==!0){let t=this.parameters;for(let n in t)t[n]!==void 0&&(e[n]=t[n]);return e}e.data={attributes:{}};let t=this.index;t!==null&&(e.data.index={type:t.array.constructor.name,array:Array.prototype.slice.call(t.array)});let n=this.attributes;for(let t in n){let r=n[t];e.data.attributes[t]=r.toJSON(e.data)}let r={},i=!1;for(let t in this.morphAttributes){let n=this.morphAttributes[t],a=[];for(let t=0,r=n.length;t<r;t++){let r=n[t];a.push(r.toJSON(e.data))}a.length>0&&(r[t]=a,i=!0)}i&&(e.data.morphAttributes=r,e.data.morphTargetsRelative=this.morphTargetsRelative);let a=this.groups;a.length>0&&(e.data.groups=JSON.parse(JSON.stringify(a)));let o=this.boundingSphere;return o!==null&&(e.data.boundingSphere=o.toJSON()),e}clone(){return new this.constructor().copy(this)}copy(e){this.index=null,this.attributes={},this.morphAttributes={},this.groups=[],this.boundingBox=null,this.boundingSphere=null;let t={};this.name=e.name;let n=e.index;n!==null&&this.setIndex(n.clone());let r=e.attributes;for(let e in r){let n=r[e];this.setAttribute(e,n.clone(t))}let i=e.morphAttributes;for(let e in i){let n=[],r=i[e];for(let e=0,i=r.length;e<i;e++)n.push(r[e].clone(t));this.morphAttributes[e]=n}this.morphTargetsRelative=e.morphTargetsRelative;let a=e.groups;for(let e=0,t=a.length;e<t;e++){let t=a[e];this.addGroup(t.start,t.count,t.materialIndex)}let o=e.boundingBox;o!==null&&(this.boundingBox=o.clone());let s=e.boundingSphere;return s!==null&&(this.boundingSphere=s.clone()),this.drawRange.start=e.drawRange.start,this.drawRange.count=e.drawRange.count,this.userData=e.userData,this._transformed=e._transformed,this}dispose(){this.dispatchEvent({type:`dispose`})}},Fn=class{constructor(e,t){this.isInterleavedBuffer=!0,this.array=e,this.stride=t,this.count=e===void 0?0:e.length/t,this.usage=P,this.updateRanges=[],this.version=0,this.uuid=pe()}onUploadCallback(){}set needsUpdate(e){e===!0&&this.version++}setUsage(e){return this.usage=e,this}addUpdateRange(e,t){this.updateRanges.push({start:e,count:t})}clearUpdateRanges(){this.updateRanges.length=0}copy(e){return this.array=new e.array.constructor(e.array),this.count=e.count,this.stride=e.stride,this.usage=e.usage,this}copyAt(e,t,n){e*=this.stride,n*=t.stride;for(let r=0,i=this.stride;r<i;r++)this.array[e+r]=t.array[n+r];return this}set(e,t=0){return this.array.set(e,t),this}clone(e){e.arrayBuffers===void 0&&(e.arrayBuffers={});let t=In(this.array);e.arrayBuffers[t]===void 0&&(e.arrayBuffers[t]=this.array.slice(0).buffer);let n=new this.array.constructor(e.arrayBuffers[t]),r=new this.constructor(n,this.stride);return r.setUsage(this.usage),r}onUpload(e){return this.onUploadCallback=e,this}toJSON(e){e.arrayBuffers===void 0&&(e.arrayBuffers={});let t=In(this.array);e.arrayBuffers[t]===void 0&&(e.arrayBuffers[t]=Array.from(new Uint32Array(this.array.slice(0).buffer)));let n={uuid:this.uuid,buffer:t,type:this.array.constructor.name,stride:this.stride};return n.usage=this.usage,n}};function In(e){return e.buffer._uuid===void 0&&(e.buffer._uuid=pe()),e.byteOffset===0&&e.byteLength===e.buffer.byteLength?e.buffer._uuid:e.buffer._uuid+`:`+e.byteOffset+`:`+e.byteLength}var Ln=new W,Rn=class e{constructor(e,t,n,r=!1){this.isInterleavedBufferAttribute=!0,this.name=``,this.data=e,this.itemSize=t,this.offset=n,this.normalized=r,this._normalizationScale=e===void 0?void 0:Me(e.array)}get count(){return this.data.count}get array(){return this.data.array}set needsUpdate(e){this.data.needsUpdate=e}applyMatrix4(e){for(let t=0,n=this.data.count;t<n;t++)Ln.fromBufferAttribute(this,t),Ln.applyMatrix4(e),this.setXYZ(t,Ln.x,Ln.y,Ln.z);return this}applyNormalMatrix(e){for(let t=0,n=this.count;t<n;t++)Ln.fromBufferAttribute(this,t),Ln.applyNormalMatrix(e),this.setXYZ(t,Ln.x,Ln.y,Ln.z);return this}transformDirection(e){for(let t=0,n=this.count;t<n;t++)Ln.fromBufferAttribute(this,t),Ln.transformDirection(e),this.setXYZ(t,Ln.x,Ln.y,Ln.z);return this}getComponent(e,t){let n=this.array[e*this.data.stride+this.offset+t];return this.normalized&&(n=this._denormalize(n)),n}setComponent(e,t,n){return this.normalized&&(n=this._normalize(n)),this.data.array[e*this.data.stride+this.offset+t]=n,this}setX(e,t){return this.normalized&&(t=this._normalize(t)),this.data.array[e*this.data.stride+this.offset]=t,this}setY(e,t){return this.normalized&&(t=this._normalize(t)),this.data.array[e*this.data.stride+this.offset+1]=t,this}setZ(e,t){return this.normalized&&(t=this._normalize(t)),this.data.array[e*this.data.stride+this.offset+2]=t,this}setW(e,t){return this.normalized&&(t=this._normalize(t)),this.data.array[e*this.data.stride+this.offset+3]=t,this}getX(e){let t=this.data.array[e*this.data.stride+this.offset];return this.normalized&&(t=this._denormalize(t)),t}getY(e){let t=this.data.array[e*this.data.stride+this.offset+1];return this.normalized&&(t=this._denormalize(t)),t}getZ(e){let t=this.data.array[e*this.data.stride+this.offset+2];return this.normalized&&(t=this._denormalize(t)),t}getW(e){let t=this.data.array[e*this.data.stride+this.offset+3];return this.normalized&&(t=this._denormalize(t)),t}setXY(e,t,n){return e=e*this.data.stride+this.offset,this.normalized&&(t=this._normalize(t),n=this._normalize(n)),this.data.array[e+0]=t,this.data.array[e+1]=n,this}setXYZ(e,t,n,r){return e=e*this.data.stride+this.offset,this.normalized&&(t=this._normalize(t),n=this._normalize(n),r=this._normalize(r)),this.data.array[e+0]=t,this.data.array[e+1]=n,this.data.array[e+2]=r,this}setXYZW(e,t,n,r,i){return e=e*this.data.stride+this.offset,this.normalized&&(t=this._normalize(t),n=this._normalize(n),r=this._normalize(r),i=this._normalize(i)),this.data.array[e+0]=t,this.data.array[e+1]=n,this.data.array[e+2]=r,this.data.array[e+3]=i,this}clone(t){if(t===void 0){oe(`InterleavedBufferAttribute.clone(): Cloning an interleaved buffer attribute will de-interleave buffer data.`);let e=[];for(let t=0;t<this.count;t++){let n=t*this.data.stride+this.offset;for(let t=0;t<this.itemSize;t++)e.push(this.data.array[n+t])}return new yn(new this.array.constructor(e),this.itemSize,this.normalized)}return t.interleavedBuffers===void 0&&(t.interleavedBuffers={}),t.interleavedBuffers[this.data.uuid]===void 0&&(t.interleavedBuffers[this.data.uuid]=this.data.clone(t)),new e(t.interleavedBuffers[this.data.uuid],this.itemSize,this.offset,this.normalized)}toJSON(e){if(e===void 0){oe(`InterleavedBufferAttribute.toJSON(): Serializing an interleaved buffer attribute will de-interleave buffer data.`);let e=[];for(let t=0;t<this.count;t++){let n=t*this.data.stride+this.offset;for(let t=0;t<this.itemSize;t++)e.push(this.data.array[n+t])}return{itemSize:this.itemSize,type:this.array.constructor.name,array:e,normalized:this.normalized}}return e.interleavedBuffers===void 0&&(e.interleavedBuffers={}),e.interleavedBuffers[this.data.uuid]===void 0&&(e.interleavedBuffers[this.data.uuid]=this.data.toJSON(e)),{isInterleavedBufferAttribute:!0,itemSize:this.itemSize,data:this.data.uuid,offset:this.offset,normalized:this.normalized}}_denormalize(e){let t=this._normalizationScale;return t===void 0?Ne(e,this.data.array):Math.max(e/t,-1)}_normalize(e){let t=this._normalizationScale;return t===void 0?Pe(e,this.data.array):Math.round(e*t)}},zn=new W,Bn=new W,Vn=new Re,Hn=class{constructor(e=new W(1,0,0),t=0){this.isPlane=!0,this.normal=e,this.constant=t}set(e,t){return this.normal.copy(e),this.constant=t,this}setComponents(e,t,n,r){return this.normal.set(e,t,n),this.constant=r,this}setFromNormalAndCoplanarPoint(e,t){return this.normal.copy(e),this.constant=-t.dot(this.normal),this}setFromCoplanarPoints(e,t,n){let r=zn.subVectors(n,t).cross(Bn.subVectors(e,t)).normalize();return this.setFromNormalAndCoplanarPoint(r,e),this}copy(e){return this.normal.copy(e.normal),this.constant=e.constant,this}normalize(){let e=1/this.normal.length();return this.normal.multiplyScalar(e),this.constant*=e,this}negate(){return this.constant*=-1,this.normal.negate(),this}distanceToPoint(e){return this.normal.dot(e)+this.constant}distanceToSphere(e){return this.distanceToPoint(e.center)-e.radius}projectPoint(e,t){return t.copy(e).addScaledVector(this.normal,-this.distanceToPoint(e))}intersectLine(e,t,n=!0){let r=e.delta(zn),i=this.normal.dot(r);if(i===0)return this.distanceToPoint(e.start)===0?t.copy(e.start):null;let a=-(e.start.dot(this.normal)+this.constant)/i;return n===!0&&(a<0||a>1)?null:t.copy(e.start).addScaledVector(r,a)}intersectsLine(e){let t=this.distanceToPoint(e.start),n=this.distanceToPoint(e.end);return t<0&&n>0||n<0&&t>0}intersectsBox(e){return e.intersectsPlane(this)}intersectsSphere(e){return e.intersectsPlane(this)}coplanarPoint(e){return e.copy(this.normal).multiplyScalar(-this.constant)}applyMatrix4(e,t){let n=t||Vn.getNormalMatrix(e),r=this.coplanarPoint(zn).applyMatrix4(e),i=this.normal.applyMatrix3(n).normalize();return this.constant=-r.dot(i),this}translate(e){return this.constant-=e.dot(this.normal),this}equals(e){return e.normal.equals(this.normal)&&e.constant===this.constant}clone(){return new this.constructor().copy(this)}toJSON(){return{normal:this.normal.toArray(),constant:this.constant}}fromJSON(e){return this.normal.fromArray(e.normal),this.constant=e.constant,this}},Un=0,Wn=class extends B{constructor(){super(),this.isMaterial=!0,Object.defineProperty(this,"id",{value:Un++}),this.uuid=pe(),this.name=``,this.type=`Material`,this.blending=1,this.side=0,this.vertexColors=!1,this.opacity=1,this.transparent=!1,this.alphaHash=!1,this.blendSrc=204,this.blendDst=205,this.blendEquation=100,this.blendSrcAlpha=null,this.blendDstAlpha=null,this.blendEquationAlpha=null,this.blendColor=new q(0,0,0),this.blendAlpha=0,this.depthFunc=3,this.depthTest=!0,this.depthWrite=!0,this.stencilWriteMask=255,this.stencilFunc=519,this.stencilRef=0,this.stencilFuncMask=255,this.stencilFail=N,this.stencilZFail=N,this.stencilZPass=N,this.stencilWrite=!1,this.clippingPlanes=null,this.clipIntersection=!1,this.clipShadows=!1,this.shadowSide=null,this.colorWrite=!0,this.precision=null,this.polygonOffset=!1,this.polygonOffsetFactor=0,this.polygonOffsetUnits=0,this.dithering=!1,this.alphaToCoverage=!1,this.premultipliedAlpha=!1,this.forceSinglePass=!1,this.allowOverride=!0,this.visible=!0,this.toneMapped=!0,this.userData={},this.version=0,this._alphaTest=0}get alphaTest(){return this._alphaTest}set alphaTest(e){this._alphaTest>0!=e>0&&this.version++,this._alphaTest=e}onBeforeRender(){}onBeforeCompile(){}customProgramCacheKey(){return this.onBeforeCompile.toString()}setValues(e){if(e!==void 0)for(let t in e){let n=e[t];if(n===void 0){L(`Material: parameter '${t}' has value of undefined.`);continue}let r=this[t];r===void 0?L(`Material: '${t}' is not a property of THREE.${this.type}.`):r&&r.isColor?r.set(n):r&&r.isVector2&&n&&n.isVector2||r&&r.isEuler&&n&&n.isEuler||r&&r.isVector3&&n&&n.isVector3?r.copy(n):this[t]=n}}toJSON(e){let t=e===void 0||typeof e==`string`;t&&(e={textures:{},images:{}});let n={metadata:{version:4.7,type:`Material`,generator:`Material.toJSON`}};n.uuid=this.uuid,n.type=this.type,n.blending=this.blending,n.side=this.side,n.shadowSide=this.shadowSide,n.vertexColors=this.vertexColors,n.opacity=this.opacity,n.transparent=this.transparent,n.blendSrc=this.blendSrc,n.blendDst=this.blendDst,n.blendEquation=this.blendEquation,n.blendSrcAlpha=this.blendSrcAlpha,n.blendDstAlpha=this.blendDstAlpha,n.blendEquationAlpha=this.blendEquationAlpha,n.blendColor=this.blendColor.getHex(),n.blendAlpha=this.blendAlpha,n.depthFunc=this.depthFunc,n.depthTest=this.depthTest,n.depthWrite=this.depthWrite,n.colorWrite=this.colorWrite,n.clipIntersection=this.clipIntersection,n.clipShadows=this.clipShadows,n.stencilWriteMask=this.stencilWriteMask,n.stencilFunc=this.stencilFunc,n.stencilRef=this.stencilRef,n.stencilFuncMask=this.stencilFuncMask,n.stencilFail=this.stencilFail,n.stencilZFail=this.stencilZFail,n.stencilZPass=this.stencilZPass,n.stencilWrite=this.stencilWrite,n.polygonOffset=this.polygonOffset,n.polygonOffsetFactor=this.polygonOffsetFactor,n.polygonOffsetUnits=this.polygonOffsetUnits,n.dithering=this.dithering,n.alphaTest=this.alphaTest,n.alphaHash=this.alphaHash,n.alphaToCoverage=this.alphaToCoverage,n.premultipliedAlpha=this.premultipliedAlpha,n.forceSinglePass=this.forceSinglePass,n.allowOverride=this.allowOverride,n.visible=this.visible,n.toneMapped=this.toneMapped,n.name=this.name,this.color&&this.color.isColor&&(n.color=this.color.getHex()),this.roughness!==void 0&&(n.roughness=this.roughness),this.metalness!==void 0&&(n.metalness=this.metalness),this.sheen!==void 0&&(n.sheen=this.sheen),this.sheenColor&&this.sheenColor.isColor&&(n.sheenColor=this.sheenColor.getHex()),this.sheenRoughness!==void 0&&(n.sheenRoughness=this.sheenRoughness),this.emissive&&this.emissive.isColor&&(n.emissive=this.emissive.getHex()),this.emissiveIntensity!==void 0&&(n.emissiveIntensity=this.emissiveIntensity),this.specular&&this.specular.isColor&&(n.specular=this.specular.getHex()),this.specularIntensity!==void 0&&(n.specularIntensity=this.specularIntensity),this.specularColor&&this.specularColor.isColor&&(n.specularColor=this.specularColor.getHex()),this.shininess!==void 0&&(n.shininess=this.shininess),this.clearcoat!==void 0&&(n.clearcoat=this.clearcoat),this.clearcoatRoughness!==void 0&&(n.clearcoatRoughness=this.clearcoatRoughness),this.diffuseRoughness!==void 0&&(n.diffuseRoughness=this.diffuseRoughness),this.diffuseRoughnessMap&&this.diffuseRoughnessMap.isTexture&&(n.diffuseRoughnessMap=this.diffuseRoughnessMap.toJSON(e).uuid),this.clearcoatMap&&this.clearcoatMap.isTexture&&(n.clearcoatMap=this.clearcoatMap.toJSON(e).uuid),this.clearcoatRoughnessMap&&this.clearcoatRoughnessMap.isTexture&&(n.clearcoatRoughnessMap=this.clearcoatRoughnessMap.toJSON(e).uuid),this.clearcoatNormalMap&&this.clearcoatNormalMap.isTexture&&(n.clearcoatNormalMap=this.clearcoatNormalMap.toJSON(e).uuid,n.clearcoatNormalScale=this.clearcoatNormalScale.toArray()),this.sheenColorMap&&this.sheenColorMap.isTexture&&(n.sheenColorMap=this.sheenColorMap.toJSON(e).uuid),this.sheenRoughnessMap&&this.sheenRoughnessMap.isTexture&&(n.sheenRoughnessMap=this.sheenRoughnessMap.toJSON(e).uuid),this.dispersion!==void 0&&(n.dispersion=this.dispersion),this.retroreflectivity!==void 0&&(n.retroreflectivity=this.retroreflectivity),this.iridescence!==void 0&&(n.iridescence=this.iridescence),this.iridescenceIOR!==void 0&&(n.iridescenceIOR=this.iridescenceIOR),this.iridescenceThicknessMinimum!==void 0&&(n.iridescenceThicknessMinimum=this.iridescenceThicknessMinimum),this.iridescenceThicknessMaximum!==void 0&&(n.iridescenceThicknessMaximum=this.iridescenceThicknessMaximum),this.iridescenceMap&&this.iridescenceMap.isTexture&&(n.iridescenceMap=this.iridescenceMap.toJSON(e).uuid),this.iridescenceThicknessMap&&this.iridescenceThicknessMap.isTexture&&(n.iridescenceThicknessMap=this.iridescenceThicknessMap.toJSON(e).uuid),this.anisotropy!==void 0&&(n.anisotropy=this.anisotropy),this.anisotropyRotation!==void 0&&(n.anisotropyRotation=this.anisotropyRotation),this.anisotropyMap&&this.anisotropyMap.isTexture&&(n.anisotropyMap=this.anisotropyMap.toJSON(e).uuid),this.map&&this.map.isTexture&&(n.map=this.map.toJSON(e).uuid),this.matcap&&this.matcap.isTexture&&(n.matcap=this.matcap.toJSON(e).uuid),this.alphaMap&&this.alphaMap.isTexture&&(n.alphaMap=this.alphaMap.toJSON(e).uuid),this.lightMap&&this.lightMap.isTexture&&(n.lightMap=this.lightMap.toJSON(e).uuid,n.lightMapIntensity=this.lightMapIntensity),this.aoMap&&this.aoMap.isTexture&&(n.aoMap=this.aoMap.toJSON(e).uuid,n.aoMapIntensity=this.aoMapIntensity),this.bumpMap&&this.bumpMap.isTexture&&(n.bumpMap=this.bumpMap.toJSON(e).uuid,n.bumpScale=this.bumpScale),this.normalMap&&this.normalMap.isTexture&&(n.normalMap=this.normalMap.toJSON(e).uuid,n.normalMapType=this.normalMapType,n.normalScale=this.normalScale.toArray()),this.displacementMap&&this.displacementMap.isTexture&&(n.displacementMap=this.displacementMap.toJSON(e).uuid,n.displacementScale=this.displacementScale,n.displacementBias=this.displacementBias),this.roughnessMap&&this.roughnessMap.isTexture&&(n.roughnessMap=this.roughnessMap.toJSON(e).uuid),this.metalnessMap&&this.metalnessMap.isTexture&&(n.metalnessMap=this.metalnessMap.toJSON(e).uuid),this.emissiveMap&&this.emissiveMap.isTexture&&(n.emissiveMap=this.emissiveMap.toJSON(e).uuid),this.specularMap&&this.specularMap.isTexture&&(n.specularMap=this.specularMap.toJSON(e).uuid),this.specularIntensityMap&&this.specularIntensityMap.isTexture&&(n.specularIntensityMap=this.specularIntensityMap.toJSON(e).uuid),this.specularColorMap&&this.specularColorMap.isTexture&&(n.specularColorMap=this.specularColorMap.toJSON(e).uuid),this.envMap&&this.envMap.isTexture&&(n.envMap=this.envMap.toJSON(e).uuid,this.combine!==void 0&&(n.combine=this.combine)),this.envMapRotation!==void 0&&(n.envMapRotation=this.envMapRotation.toArray()),this.envMapIntensity!==void 0&&(n.envMapIntensity=this.envMapIntensity),this.reflectivity!==void 0&&(n.reflectivity=this.reflectivity),this.refractionRatio!==void 0&&(n.refractionRatio=this.refractionRatio),this.gradientMap&&this.gradientMap.isTexture&&(n.gradientMap=this.gradientMap.toJSON(e).uuid),this.transmission!==void 0&&(n.transmission=this.transmission),this.transmissionMap&&this.transmissionMap.isTexture&&(n.transmissionMap=this.transmissionMap.toJSON(e).uuid),this.thickness!==void 0&&(n.thickness=this.thickness),this.thicknessMap&&this.thicknessMap.isTexture&&(n.thicknessMap=this.thicknessMap.toJSON(e).uuid),this.attenuationDistance!==void 0&&(n.attenuationDistance=this.attenuationDistance),this.attenuationColor!==void 0&&(n.attenuationColor=this.attenuationColor.getHex()),this.size!==void 0&&(n.size=this.size),this.sizeAttenuation!==void 0&&(n.sizeAttenuation=this.sizeAttenuation),Array.isArray(this.clippingPlanes)&&this.clippingPlanes.length>0&&(n.clippingPlanes=this.clippingPlanes.map(e=>e.toJSON())),this.rotation!==void 0&&(n.rotation=this.rotation),this.depthPacking!==void 0&&(n.depthPacking=this.depthPacking),this.linewidth!==void 0&&(n.linewidth=this.linewidth),this.linecap!==void 0&&(n.linecap=this.linecap),this.linejoin!==void 0&&(n.linejoin=this.linejoin),this.dashSize!==void 0&&(n.dashSize=this.dashSize),this.gapSize!==void 0&&(n.gapSize=this.gapSize),this.scale!==void 0&&(n.scale=this.scale),this.wireframe!==void 0&&(n.wireframe=this.wireframe),this.wireframeLinewidth!==void 0&&(n.wireframeLinewidth=this.wireframeLinewidth),this.wireframeLinecap!==void 0&&(n.wireframeLinecap=this.wireframeLinecap),this.wireframeLinejoin!==void 0&&(n.wireframeLinejoin=this.wireframeLinejoin),this.flatShading!==void 0&&(n.flatShading=this.flatShading),this.fog!==void 0&&(n.fog=this.fog),Object.keys(this.userData).length>0&&(n.userData=this.userData);function r(e){let t=[];for(let n in e){let r=e[n];delete r.metadata,t.push(r)}return t}if(t){let t=r(e.textures),i=r(e.images);t.length>0&&(n.textures=t),i.length>0&&(n.images=i)}return n}fromJSON(e,t){if(e.uuid!==void 0&&(this.uuid=e.uuid),e.name!==void 0&&(this.name=e.name),e.color!==void 0&&this.color!==void 0&&this.color.setHex(e.color),e.roughness!==void 0&&(this.roughness=e.roughness),e.metalness!==void 0&&(this.metalness=e.metalness),e.sheen!==void 0&&(this.sheen=e.sheen),e.sheenColor!==void 0&&(this.sheenColor=new q().setHex(e.sheenColor)),e.sheenRoughness!==void 0&&(this.sheenRoughness=e.sheenRoughness),e.emissive!==void 0&&this.emissive!==void 0&&this.emissive.setHex(e.emissive),e.specular!==void 0&&this.specular!==void 0&&this.specular.setHex(e.specular),e.specularIntensity!==void 0&&(this.specularIntensity=e.specularIntensity),e.specularColor!==void 0&&this.specularColor!==void 0&&this.specularColor.setHex(e.specularColor),e.shininess!==void 0&&(this.shininess=e.shininess),e.clearcoat!==void 0&&(this.clearcoat=e.clearcoat),e.clearcoatRoughness!==void 0&&(this.clearcoatRoughness=e.clearcoatRoughness),e.diffuseRoughness!==void 0&&(this.diffuseRoughness=e.diffuseRoughness),e.dispersion!==void 0&&(this.dispersion=e.dispersion),e.retroreflectivity!==void 0&&(this.retroreflectivity=e.retroreflectivity),e.iridescence!==void 0&&(this.iridescence=e.iridescence),e.iridescenceIOR!==void 0&&(this.iridescenceIOR=e.iridescenceIOR),e.iridescenceThicknessMinimum!==void 0&&(this.iridescenceThicknessMinimum=e.iridescenceThicknessMinimum),e.iridescenceThicknessMaximum!==void 0&&(this.iridescenceThicknessMaximum=e.iridescenceThicknessMaximum),e.iridescenceThicknessRange!==void 0&&(this.iridescenceThicknessMinimum=e.iridescenceThicknessRange[0],this.iridescenceThicknessMaximum=e.iridescenceThicknessRange[1]),e.transmission!==void 0&&(this.transmission=e.transmission),e.thickness!==void 0&&(this.thickness=e.thickness),e.attenuationDistance!==void 0&&(this.attenuationDistance=e.attenuationDistance),e.attenuationColor!==void 0&&this.attenuationColor!==void 0&&this.attenuationColor.setHex(e.attenuationColor),e.anisotropy!==void 0&&(this.anisotropy=e.anisotropy),e.anisotropyRotation!==void 0&&(this.anisotropyRotation=e.anisotropyRotation),e.fog!==void 0&&(this.fog=e.fog),e.flatShading!==void 0&&(this.flatShading=e.flatShading),e.blending!==void 0&&(this.blending=e.blending),e.combine!==void 0&&(this.combine=e.combine),e.side!==void 0&&(this.side=e.side),e.shadowSide!==void 0&&(this.shadowSide=e.shadowSide),e.opacity!==void 0&&(this.opacity=e.opacity),e.transparent!==void 0&&(this.transparent=e.transparent),e.alphaTest!==void 0&&(this.alphaTest=e.alphaTest),e.alphaHash!==void 0&&(this.alphaHash=e.alphaHash),e.depthFunc!==void 0&&(this.depthFunc=e.depthFunc),e.depthTest!==void 0&&(this.depthTest=e.depthTest),e.depthWrite!==void 0&&(this.depthWrite=e.depthWrite),e.colorWrite!==void 0&&(this.colorWrite=e.colorWrite),e.clippingPlanes!==void 0&&(this.clippingPlanes=e.clippingPlanes.map(e=>new Hn().fromJSON(e))),e.clipIntersection!==void 0&&(this.clipIntersection=e.clipIntersection),e.clipShadows!==void 0&&(this.clipShadows=e.clipShadows),e.depthPacking!==void 0&&(this.depthPacking=e.depthPacking),e.blendSrc!==void 0&&(this.blendSrc=e.blendSrc),e.blendDst!==void 0&&(this.blendDst=e.blendDst),e.blendEquation!==void 0&&(this.blendEquation=e.blendEquation),e.blendSrcAlpha!==void 0&&(this.blendSrcAlpha=e.blendSrcAlpha),e.blendDstAlpha!==void 0&&(this.blendDstAlpha=e.blendDstAlpha),e.blendEquationAlpha!==void 0&&(this.blendEquationAlpha=e.blendEquationAlpha),e.blendColor!==void 0&&this.blendColor!==void 0&&this.blendColor.setHex(e.blendColor),e.blendAlpha!==void 0&&(this.blendAlpha=e.blendAlpha),e.stencilWriteMask!==void 0&&(this.stencilWriteMask=e.stencilWriteMask),e.stencilFunc!==void 0&&(this.stencilFunc=e.stencilFunc),e.stencilRef!==void 0&&(this.stencilRef=e.stencilRef),e.stencilFuncMask!==void 0&&(this.stencilFuncMask=e.stencilFuncMask),e.stencilFail!==void 0&&(this.stencilFail=e.stencilFail),e.stencilZFail!==void 0&&(this.stencilZFail=e.stencilZFail),e.stencilZPass!==void 0&&(this.stencilZPass=e.stencilZPass),e.stencilWrite!==void 0&&(this.stencilWrite=e.stencilWrite),e.wireframe!==void 0&&(this.wireframe=e.wireframe),e.wireframeLinewidth!==void 0&&(this.wireframeLinewidth=e.wireframeLinewidth),e.wireframeLinecap!==void 0&&(this.wireframeLinecap=e.wireframeLinecap),e.wireframeLinejoin!==void 0&&(this.wireframeLinejoin=e.wireframeLinejoin),e.rotation!==void 0&&(this.rotation=e.rotation),e.linewidth!==void 0&&(this.linewidth=e.linewidth),e.linecap!==void 0&&(this.linecap=e.linecap),e.linejoin!==void 0&&(this.linejoin=e.linejoin),e.dashSize!==void 0&&(this.dashSize=e.dashSize),e.gapSize!==void 0&&(this.gapSize=e.gapSize),e.scale!==void 0&&(this.scale=e.scale),e.polygonOffset!==void 0&&(this.polygonOffset=e.polygonOffset),e.polygonOffsetFactor!==void 0&&(this.polygonOffsetFactor=e.polygonOffsetFactor),e.polygonOffsetUnits!==void 0&&(this.polygonOffsetUnits=e.polygonOffsetUnits),e.dithering!==void 0&&(this.dithering=e.dithering),e.alphaToCoverage!==void 0&&(this.alphaToCoverage=e.alphaToCoverage),e.premultipliedAlpha!==void 0&&(this.premultipliedAlpha=e.premultipliedAlpha),e.forceSinglePass!==void 0&&(this.forceSinglePass=e.forceSinglePass),e.allowOverride!==void 0&&(this.allowOverride=e.allowOverride),e.visible!==void 0&&(this.visible=e.visible),e.toneMapped!==void 0&&(this.toneMapped=e.toneMapped),e.userData!==void 0&&(this.userData=e.userData),e.vertexColors!==void 0&&(this.vertexColors=typeof e.vertexColors==`number`?e.vertexColors>0:e.vertexColors),e.size!==void 0&&(this.size=e.size),e.sizeAttenuation!==void 0&&(this.sizeAttenuation=e.sizeAttenuation),e.map!==void 0&&(this.map=t[e.map]||null),e.matcap!==void 0&&(this.matcap=t[e.matcap]||null),e.alphaMap!==void 0&&(this.alphaMap=t[e.alphaMap]||null),e.bumpMap!==void 0&&(this.bumpMap=t[e.bumpMap]||null),e.bumpScale!==void 0&&(this.bumpScale=e.bumpScale),e.normalMap!==void 0&&(this.normalMap=t[e.normalMap]||null),e.normalMapType!==void 0&&(this.normalMapType=e.normalMapType),e.normalScale!==void 0){let t=e.normalScale;Array.isArray(t)===!1&&(t=[t,t]),this.normalScale=new U().fromArray(t)}return e.displacementMap!==void 0&&(this.displacementMap=t[e.displacementMap]||null),e.displacementScale!==void 0&&(this.displacementScale=e.displacementScale),e.displacementBias!==void 0&&(this.displacementBias=e.displacementBias),e.roughnessMap!==void 0&&(this.roughnessMap=t[e.roughnessMap]||null),e.metalnessMap!==void 0&&(this.metalnessMap=t[e.metalnessMap]||null),e.emissiveMap!==void 0&&(this.emissiveMap=t[e.emissiveMap]||null),e.emissiveIntensity!==void 0&&(this.emissiveIntensity=e.emissiveIntensity),e.specularMap!==void 0&&(this.specularMap=t[e.specularMap]||null),e.specularIntensityMap!==void 0&&(this.specularIntensityMap=t[e.specularIntensityMap]||null),e.specularColorMap!==void 0&&(this.specularColorMap=t[e.specularColorMap]||null),e.envMap!==void 0&&(this.envMap=t[e.envMap]||null),e.envMapRotation!==void 0&&this.envMapRotation.fromArray(e.envMapRotation),e.envMapIntensity!==void 0&&(this.envMapIntensity=e.envMapIntensity),e.reflectivity!==void 0&&(this.reflectivity=e.reflectivity),e.refractionRatio!==void 0&&(this.refractionRatio=e.refractionRatio),e.lightMap!==void 0&&(this.lightMap=t[e.lightMap]||null),e.lightMapIntensity!==void 0&&(this.lightMapIntensity=e.lightMapIntensity),e.aoMap!==void 0&&(this.aoMap=t[e.aoMap]||null),e.aoMapIntensity!==void 0&&(this.aoMapIntensity=e.aoMapIntensity),e.gradientMap!==void 0&&(this.gradientMap=t[e.gradientMap]||null),e.clearcoatMap!==void 0&&(this.clearcoatMap=t[e.clearcoatMap]||null),e.clearcoatRoughnessMap!==void 0&&(this.clearcoatRoughnessMap=t[e.clearcoatRoughnessMap]||null),e.clearcoatNormalMap!==void 0&&(this.clearcoatNormalMap=t[e.clearcoatNormalMap]||null),e.clearcoatNormalScale!==void 0&&(this.clearcoatNormalScale=new U().fromArray(e.clearcoatNormalScale)),e.diffuseRoughnessMap!==void 0&&(this.diffuseRoughnessMap=t[e.diffuseRoughnessMap]||null),e.iridescenceMap!==void 0&&(this.iridescenceMap=t[e.iridescenceMap]||null),e.iridescenceThicknessMap!==void 0&&(this.iridescenceThicknessMap=t[e.iridescenceThicknessMap]||null),e.transmissionMap!==void 0&&(this.transmissionMap=t[e.transmissionMap]||null),e.thicknessMap!==void 0&&(this.thicknessMap=t[e.thicknessMap]||null),e.anisotropyMap!==void 0&&(this.anisotropyMap=t[e.anisotropyMap]||null),e.sheenColorMap!==void 0&&(this.sheenColorMap=t[e.sheenColorMap]||null),e.sheenRoughnessMap!==void 0&&(this.sheenRoughnessMap=t[e.sheenRoughnessMap]||null),this}clone(){return new this.constructor().copy(this)}copy(e){this.name=e.name,this.blending=e.blending,this.side=e.side,this.vertexColors=e.vertexColors,this.opacity=e.opacity,this.transparent=e.transparent,this.blendSrc=e.blendSrc,this.blendDst=e.blendDst,this.blendEquation=e.blendEquation,this.blendSrcAlpha=e.blendSrcAlpha,this.blendDstAlpha=e.blendDstAlpha,this.blendEquationAlpha=e.blendEquationAlpha,this.blendColor.copy(e.blendColor),this.blendAlpha=e.blendAlpha,this.depthFunc=e.depthFunc,this.depthTest=e.depthTest,this.depthWrite=e.depthWrite,this.stencilWriteMask=e.stencilWriteMask,this.stencilFunc=e.stencilFunc,this.stencilRef=e.stencilRef,this.stencilFuncMask=e.stencilFuncMask,this.stencilFail=e.stencilFail,this.stencilZFail=e.stencilZFail,this.stencilZPass=e.stencilZPass,this.stencilWrite=e.stencilWrite;let t=e.clippingPlanes,n=null;if(t!==null){let e=t.length;n=Array(e);for(let r=0;r!==e;++r)n[r]=t[r].clone()}return this.clippingPlanes=n,this.clipIntersection=e.clipIntersection,this.clipShadows=e.clipShadows,this.shadowSide=e.shadowSide,this.colorWrite=e.colorWrite,this.precision=e.precision,this.polygonOffset=e.polygonOffset,this.polygonOffsetFactor=e.polygonOffsetFactor,this.polygonOffsetUnits=e.polygonOffsetUnits,this.dithering=e.dithering,this.alphaTest=e.alphaTest,this.alphaHash=e.alphaHash,this.alphaToCoverage=e.alphaToCoverage,this.premultipliedAlpha=e.premultipliedAlpha,this.forceSinglePass=e.forceSinglePass,this.allowOverride=e.allowOverride,this.visible=e.visible,this.toneMapped=e.toneMapped,this.userData=JSON.parse(JSON.stringify(e.userData)),this}dispose(){this.dispatchEvent({type:`dispose`})}set needsUpdate(e){e===!0&&this.version++}},Gn=class extends Wn{constructor(e){super(),this.isSpriteMaterial=!0,this.type=`SpriteMaterial`,this.color=new q(0xffffff),this.map=null,this.alphaMap=null,this.rotation=0,this.sizeAttenuation=!0,this.transparent=!0,this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.alphaMap=e.alphaMap,this.rotation=e.rotation,this.sizeAttenuation=e.sizeAttenuation,this.fog=e.fog,this}},Kn,qn=new W,Jn=new W,Yn=new W,Xn=new U,Zn=new U,Qn=new rt,$n=new W,er=new W,tr=new W,nr=new U,rr=new U,ir=new U,ar=class extends At{constructor(e=new Gn){if(super(),this.isSprite=!0,this.type=`Sprite`,Kn===void 0){Kn=new Pn;let e=new Fn(new Float32Array([-.5,-.5,0,0,0,.5,-.5,0,1,0,.5,.5,0,1,1,-.5,.5,0,0,1]),5);Kn.setIndex([0,1,2,0,2,3]),Kn.setAttribute(`position`,new Rn(e,3,0,!1)),Kn.setAttribute(`uv`,new Rn(e,2,3,!1))}this.geometry=Kn,this.material=e,this.center=new U(.5,.5),this.count=1}intersectsFrustum(e){return e.intersectsSprite(this)}raycast(e,t){e.camera===null&&R(`Sprite: "Raycaster.camera" needs to be set in order to raycast against sprites.`),Jn.setFromMatrixScale(this.matrixWorld),Qn.copy(e.camera.matrixWorld),this.modelViewMatrix.multiplyMatrices(e.camera.matrixWorldInverse,this.matrixWorld),Yn.setFromMatrixPosition(this.modelViewMatrix),e.camera.isPerspectiveCamera&&this.material.sizeAttenuation===!1&&Jn.multiplyScalar(-Yn.z);let n=this.material.rotation,r,i;n!==0&&(i=Math.cos(n),r=Math.sin(n));let a=this.center;or($n.set(-.5,-.5,0),Yn,a,Jn,r,i),or(er.set(.5,-.5,0),Yn,a,Jn,r,i),or(tr.set(.5,.5,0),Yn,a,Jn,r,i),nr.set(0,0),rr.set(1,0),ir.set(1,1);let o=e.ray.intersectTriangle($n,er,tr,!1,qn);if(o===null&&(or(er.set(-.5,.5,0),Yn,a,Jn,r,i),rr.set(0,1),o=e.ray.intersectTriangle($n,tr,er,!1,qn),o===null))return;let s=e.ray.origin.distanceTo(qn);s<e.near||s>e.far||t.push({distance:s,point:qn.clone(),uv:$t.getInterpolation(qn,$n,er,tr,nr,rr,ir,new U),face:null,object:this})}copy(e,t){return super.copy(e,t),e.center!==void 0&&this.center.copy(e.center),this.material=e.material,this}toJSON(e){let t=super.toJSON(e);return t.object.center=this.center.toArray(),t}};function or(e,t,n,r,i,a){Xn.subVectors(e,n).addScalar(.5).multiply(r),i===void 0?Zn.copy(Xn):(Zn.x=a*Xn.x-i*Xn.y,Zn.y=i*Xn.x+a*Xn.y),e.copy(t),e.x+=Zn.x,e.y+=Zn.y,e.applyMatrix4(Qn)}var sr=new W,cr=new W,lr=new W,ur=new W,dr=class{constructor(e=new W,t=new W(0,0,-1)){this.origin=e,this.direction=t}set(e,t){return this.origin.copy(e),this.direction.copy(t),this}copy(e){return this.origin.copy(e.origin),this.direction.copy(e.direction),this}at(e,t){return t.copy(this.origin).addScaledVector(this.direction,e)}lookAt(e){return this.direction.copy(e).sub(this.origin).normalize(),this}recast(e){return this.origin.copy(this.at(e,sr)),this}closestPointToPoint(e,t){t.subVectors(e,this.origin);let n=t.dot(this.direction);return n<0?t.copy(this.origin):t.copy(this.origin).addScaledVector(this.direction,n)}distanceToPoint(e){return Math.sqrt(this.distanceSqToPoint(e))}distanceSqToPoint(e){let t=sr.subVectors(e,this.origin).dot(this.direction);return t<0?this.origin.distanceToSquared(e):(sr.copy(this.origin).addScaledVector(this.direction,t),sr.distanceToSquared(e))}distanceSqToSegment(e,t,n,r){cr.copy(e).add(t).multiplyScalar(.5),lr.copy(t).sub(e).normalize(),ur.copy(this.origin).sub(cr);let i=e.distanceTo(t)*.5,a=-this.direction.dot(lr),o=ur.dot(this.direction),s=-ur.dot(lr),c=ur.lengthSq(),l=Math.abs(1-a*a),u,d,f,p;if(l>0){if(u=a*s-o,d=a*o-s,p=i*l,u>=0){if(d>=-p){if(d<=p){let e=1/l;u*=e,d*=e,f=u*(u+a*d+2*o)+d*(a*u+d+2*s)+c}else d=i,u=Math.max(0,-(a*d+o)),f=-u*u+d*(d+2*s)+c}else d=-i,u=Math.max(0,-(a*d+o)),f=-u*u+d*(d+2*s)+c}else d<=-p?(u=Math.max(0,-(-a*i+o)),d=u>0?-i:Math.min(Math.max(-i,-s),i),f=-u*u+d*(d+2*s)+c):d<=p?(u=0,d=Math.min(Math.max(-i,-s),i),f=d*(d+2*s)+c):(u=Math.max(0,-(a*i+o)),d=u>0?i:Math.min(Math.max(-i,-s),i),f=-u*u+d*(d+2*s)+c)}else d=a>0?-i:i,u=Math.max(0,-(a*d+o)),f=-u*u+d*(d+2*s)+c;return n&&n.copy(this.origin).addScaledVector(this.direction,u),r&&r.copy(cr).addScaledVector(lr,d),f}intersectSphere(e,t){if(e.radius<0)return null;sr.subVectors(e.center,this.origin);let n=sr.dot(this.direction),r=sr.dot(sr)-n*n,i=e.radius*e.radius;if(r>i)return null;let a=Math.sqrt(i-r),o=n-a,s=n+a;return s<0?null:o<0?this.at(s,t):this.at(o,t)}intersectsSphere(e){return e.radius<0?!1:this.distanceSqToPoint(e.center)<=e.radius*e.radius}distanceToPlane(e){let t=e.normal.dot(this.direction);if(t===0)return e.distanceToPoint(this.origin)===0?0:null;let n=-(this.origin.dot(e.normal)+e.constant)/t;return n>=0?n:null}intersectPlane(e,t){let n=this.distanceToPlane(e);return n===null?null:this.at(n,t)}intersectsPlane(e){let t=e.distanceToPoint(this.origin);return t===0||e.normal.dot(this.direction)*t<0}intersectBox(e,t){let n,r,i,a,o,s,c=1/this.direction.x,l=1/this.direction.y,u=1/this.direction.z,d=this.origin;return c>=0?(n=(e.min.x-d.x)*c,r=(e.max.x-d.x)*c):(n=(e.max.x-d.x)*c,r=(e.min.x-d.x)*c),l>=0?(i=(e.min.y-d.y)*l,a=(e.max.y-d.y)*l):(i=(e.max.y-d.y)*l,a=(e.min.y-d.y)*l),n>a||i>r||((i>n||isNaN(n))&&(n=i),(a<r||isNaN(r))&&(r=a),u>=0?(o=(e.min.z-d.z)*u,s=(e.max.z-d.z)*u):(o=(e.max.z-d.z)*u,s=(e.min.z-d.z)*u),n>s||o>r)||((o>n||n!==n)&&(n=o),(s<r||r!==r)&&(r=s),r<0)?null:this.at(n>=0?n:r,t)}intersectsBox(e){return this.intersectBox(e,sr)!==null}intersectTriangle(e,t,n,r,i){let a=this.origin,o=this.direction,s=o.x,c=o.y,l=o.z,u=e.x-a.x,d=e.y-a.y,f=e.z-a.z,p=t.x-a.x,m=t.y-a.y,h=t.z-a.z,g=n.x-a.x,_=n.y-a.y,v=n.z-a.z,y=Math.abs(s),b=Math.abs(c),x=Math.abs(l),S,C,w,T,E,D,O,k,A,j,M,N;if(y>=b&&y>=x?(w=s,D=u,A=p,N=g,s>=0?(S=c,C=l,T=d,E=f,O=m,k=h,j=_,M=v):(S=l,C=c,T=f,E=d,O=h,k=m,j=v,M=_)):b>=x?(w=c,D=d,A=m,N=_,c>=0?(S=l,C=s,T=f,E=u,O=h,k=p,j=v,M=g):(S=s,C=l,T=u,E=f,O=p,k=h,j=g,M=v)):(w=l,D=f,A=h,N=v,l>=0?(S=s,C=c,T=u,E=d,O=p,k=m,j=g,M=_):(S=c,C=s,T=d,E=u,O=m,k=p,j=_,M=g)),w===0)return null;let P=S/w,ee=C/w,te=1/w,ne=T-P*D,F=E-ee*D,re=O-P*A,ie=k-ee*A,ae=j-P*N,oe=M-ee*N,I=ae*ie-oe*re,L=ne*oe-F*ae,R=re*F-ie*ne;if(r){if(I<0||L<0||R<0)return null}else if((I<0||L<0||R<0)&&(I>0||L>0||R>0))return null;let z=I+L+R;if(z===0)return null;let se=te*(I*D+L*A+R*N);return(z>0?se<0:se>0)?null:this.at(se/z,i)}applyMatrix4(e){return this.origin.applyMatrix4(e),this.direction.transformDirection(e),this}equals(e){return e.origin.equals(this.origin)&&e.direction.equals(this.direction)}clone(){return new this.constructor().copy(this)}},fr=class extends Wn{constructor(e){super(),this.isMeshBasicMaterial=!0,this.type=`MeshBasicMaterial`,this.color=new q(0xffffff),this.map=null,this.lightMap=null,this.lightMapIntensity=1,this.aoMap=null,this.aoMapIntensity=1,this.specularMap=null,this.alphaMap=null,this.envMap=null,this.envMapRotation=new pt,this.combine=0,this.reflectivity=1,this.refractionRatio=.98,this.wireframe=!1,this.wireframeLinewidth=1,this.wireframeLinecap=`round`,this.wireframeLinejoin=`round`,this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.lightMap=e.lightMap,this.lightMapIntensity=e.lightMapIntensity,this.aoMap=e.aoMap,this.aoMapIntensity=e.aoMapIntensity,this.specularMap=e.specularMap,this.alphaMap=e.alphaMap,this.envMap=e.envMap,this.envMapRotation.copy(e.envMapRotation),this.combine=e.combine,this.reflectivity=e.reflectivity,this.refractionRatio=e.refractionRatio,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.wireframeLinecap=e.wireframeLinecap,this.wireframeLinejoin=e.wireframeLinejoin,this.fog=e.fog,this}},pr=new rt,mr=new dr,hr=new En,gr=new W,J=new W,_r=new W,vr=new W,yr=new W,br=new W,xr=new W,Sr=new W,Y=class extends At{constructor(e=new Pn,t=new fr){super(),this.isMesh=!0,this.type=`Mesh`,this.geometry=e,this.material=t,this.morphTargetDictionary=void 0,this.morphTargetInfluences=void 0,this.count=1,this.updateMorphTargets()}copy(e,t){return super.copy(e,t),this.morphTargetInfluences=e.morphTargetInfluences===void 0?void 0:e.morphTargetInfluences.slice(),this.morphTargetDictionary=e.morphTargetDictionary===void 0?void 0:Object.assign({},e.morphTargetDictionary),this.material=Array.isArray(e.material)?e.material.slice():e.material,this.geometry=e.geometry,this}updateMorphTargets(){let e=this.geometry.morphAttributes,t=Object.keys(e);if(t.length>0){let n=e[t[0]];if(n!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let e=0,t=n.length;e<t;e++){let t=n[e].name||String(e);this.morphTargetInfluences.push(0),this.morphTargetDictionary[t]=e}}}}getVertexPosition(e,t){let n=this.geometry,r=n.attributes.position,i=n.morphAttributes.position,a=n.morphTargetsRelative;t.fromBufferAttribute(r,e);let o=this.morphTargetInfluences;if(i&&o){br.set(0,0,0);for(let n=0,r=i.length;n<r;n++){let r=o[n],s=i[n];r!==0&&(yr.fromBufferAttribute(s,e),a?br.addScaledVector(yr,r):br.addScaledVector(yr.sub(t),r))}t.add(br)}return t}intersectsFrustum(e){return e.intersectsObject(this)}raycast(e,t){let n=this.geometry,r=this.material,i=this.matrixWorld;r!==void 0&&(n.boundingSphere===null&&n.computeBoundingSphere(),hr.copy(n.boundingSphere),hr.applyMatrix4(i),mr.copy(e.ray).recast(e.near),hr.containsPoint(mr.origin)===!1&&(mr.intersectSphere(hr,gr)===null||mr.origin.distanceToSquared(gr)>(e.far-e.near)**2)||(pr.copy(i).invert(),mr.copy(e.ray).applyMatrix4(pr),(n.boundingBox===null||mr.intersectsBox(n.boundingBox)!==!1)&&this._computeIntersections(e,t,mr)))}_computeIntersections(e,t,n){let r,i=this.geometry,a=this.material,o=i.index,s=i.attributes.position,c=i.attributes.uv,l=i.attributes.uv1,u=i.attributes.normal,d=i.groups,f=i.drawRange;if(o!==null){if(Array.isArray(a))for(let i=0,s=d.length;i<s;i++){let s=d[i],p=a[s.materialIndex],m=Math.max(s.start,f.start),h=Math.min(o.count,Math.min(s.start+s.count,f.start+f.count));for(let i=m,a=h;i<a;i+=3){let a=o.getX(i),d=o.getX(i+1),f=o.getX(i+2);r=wr(this,p,e,n,c,l,u,a,d,f),r&&(r.faceIndex=Math.floor(i/3),r.face.materialIndex=s.materialIndex,t.push(r))}}else{let i=Math.max(0,f.start),s=Math.min(o.count,f.start+f.count);for(let d=i,f=s;d<f;d+=3){let i=o.getX(d),s=o.getX(d+1),f=o.getX(d+2);r=wr(this,a,e,n,c,l,u,i,s,f),r&&(r.faceIndex=Math.floor(d/3),t.push(r))}}}else if(s!==void 0){if(Array.isArray(a))for(let i=0,o=d.length;i<o;i++){let o=d[i],p=a[o.materialIndex],m=Math.max(o.start,f.start),h=Math.min(s.count,Math.min(o.start+o.count,f.start+f.count));for(let i=m,a=h;i<a;i+=3){let a=i,s=i+1,d=i+2;r=wr(this,p,e,n,c,l,u,a,s,d),r&&(r.faceIndex=Math.floor(i/3),r.face.materialIndex=o.materialIndex,t.push(r))}}else{let i=Math.max(0,f.start),o=Math.min(s.count,f.start+f.count);for(let s=i,d=o;s<d;s+=3){let i=s,o=s+1,d=s+2;r=wr(this,a,e,n,c,l,u,i,o,d),r&&(r.faceIndex=Math.floor(s/3),t.push(r))}}}}};function Cr(e,t,n,r,i,a,o,s){let c;if(c=t.side===1?r.intersectTriangle(o,a,i,!0,s):r.intersectTriangle(i,a,o,t.side===0,s),c===null)return null;Sr.copy(s),Sr.applyMatrix4(e.matrixWorld);let l=n.ray.origin.distanceTo(Sr);return l<n.near||l>n.far?null:{distance:l,point:Sr.clone(),object:e}}function wr(e,t,n,r,i,a,o,s,c,l){e.getVertexPosition(s,J),e.getVertexPosition(c,_r),e.getVertexPosition(l,vr);let u=Cr(e,t,n,r,J,_r,vr,xr);if(u){let e=new W;$t.getBarycoord(xr,J,_r,vr,e),i&&(u.uv=$t.getInterpolatedAttribute(i,s,c,l,e,new U)),a&&(u.uv1=$t.getInterpolatedAttribute(a,s,c,l,e,new U)),o&&(u.normal=$t.getInterpolatedAttribute(o,s,c,l,e,new W),u.normal.dot(r.direction)>0&&u.normal.multiplyScalar(-1));let t={a:s,b:c,c:l,normal:new W,materialIndex:0};$t.getNormal(J,_r,vr,t.normal),u.face=t,u.barycoord=e}return u}var Tr=class extends Ze{constructor(e=null,t=1,n=1,i,a,o,s,c,l=r,u=r,d,f){super(null,o,s,c,l,u,i,a,d,f),this.isDataTexture=!0,this.image={data:e,width:t,height:n},this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1}},Er=class extends yn{constructor(e,t,n,r=1){super(e,t,n),this.isInstancedBufferAttribute=!0,this.meshPerAttribute=r}copy(e){return super.copy(e),this.meshPerAttribute=e.meshPerAttribute,this}toJSON(){let e=super.toJSON();return e.meshPerAttribute=this.meshPerAttribute,e.isInstancedBufferAttribute=!0,e}},Dr=new rt,Or=new rt,kr=[],Ar=new en,jr=new rt,Mr=new Y,Nr=new En,Pr=class extends Y{constructor(e,t,n){super(e,t),this.isInstancedMesh=!0,this.instanceMatrix=new Er(new Float32Array(n*16),16),this.instanceColor=null,this.morphTexture=null,this.count=n,this.boundingBox=null,this.boundingSphere=null;for(let e=0;e<n;e++)this.setMatrixAt(e,jr)}computeBoundingBox(){let e=this.geometry,t=this.count;this.boundingBox===null&&(this.boundingBox=new en),e.boundingBox===null&&e.computeBoundingBox(),this.boundingBox.makeEmpty();for(let n=0;n<t;n++)this.getMatrixAt(n,Dr),Ar.copy(e.boundingBox).applyMatrix4(Dr),this.boundingBox.union(Ar)}computeBoundingSphere(){let e=this.geometry,t=this.count;this.boundingSphere===null&&(this.boundingSphere=new En),e.boundingSphere===null&&e.computeBoundingSphere(),this.boundingSphere.makeEmpty();for(let n=0;n<t;n++)this.getMatrixAt(n,Dr),Nr.copy(e.boundingSphere).applyMatrix4(Dr),this.boundingSphere.union(Nr)}copy(e,t){return super.copy(e,t),this.instanceMatrix.copy(e.instanceMatrix),this.morphTexture=e.morphTexture===null?null:e.morphTexture.clone(),this.instanceColor=e.instanceColor===null?null:e.instanceColor.clone(),this.count=e.count,this.boundingBox=e.boundingBox===null?null:e.boundingBox.clone(),this.boundingSphere=e.boundingSphere===null?null:e.boundingSphere.clone(),this}getColorAt(e,t){return this.instanceColor===null?t.setRGB(1,1,1):t.fromArray(this.instanceColor.array,e*3)}getMatrixAt(e,t){return t.fromArray(this.instanceMatrix.array,e*16)}getMorphAt(e,t){let n=t.morphTargetInfluences,r=this.morphTexture.source.data.data,i=e*(n.length+1)+1;for(let e=0;e<n.length;e++)n[e]=r[i+e]}raycast(e,t){let n=this.matrixWorld,r=this.count;if(Mr.geometry=this.geometry,Mr.material=this.material,Mr.material!==void 0&&(this.boundingSphere===null&&this.computeBoundingSphere(),Nr.copy(this.boundingSphere),Nr.applyMatrix4(n),e.ray.intersectsSphere(Nr)!==!1))for(let i=0;i<r;i++){this.getMatrixAt(i,Dr),Or.multiplyMatrices(n,Dr),Mr.matrixWorld=Or,Mr.raycast(e,kr);for(let e=0,n=kr.length;e<n;e++){let n=kr[e];n.instanceId=i,n.object=this,t.push(n)}kr.length=0}}setColorAt(e,t){return this.instanceColor===null&&(this.instanceColor=new Er(new Float32Array(this.instanceMatrix.count*3).fill(1),3)),t.toArray(this.instanceColor.array,e*3),this}setMatrixAt(e,t){return t.toArray(this.instanceMatrix.array,e*16),this}setMorphAt(e,t){let n=t.morphTargetInfluences,r=n.length+1;this.morphTexture===null&&(this.morphTexture=new Tr(new Float32Array(r*this.count),r,this.count,_,l));let i=this.morphTexture.source.data.data,a=0;for(let e=0;e<n.length;e++)a+=n[e];let o=this.geometry.morphTargetsRelative?1:1-a,s=r*e;return i[s]=o,i.set(n,s+1),this}updateMorphTargets(){}dispose(){super.dispose(),this.instanceMatrix.dispose(),this.instanceColor!==null&&this.instanceColor.dispose(),this.morphTexture!==null&&(this.morphTexture.dispose(),this.morphTexture=null)}},Fr=new En,Ir=new U(.5,.5),Lr=new W,Rr=class{constructor(e=new Hn,t=new Hn,n=new Hn,r=new Hn,i=new Hn,a=new Hn){this.planes=[e,t,n,r,i,a]}set(e,t,n,r,i,a){let o=this.planes;return o[0].copy(e),o[1].copy(t),o[2].copy(n),o[3].copy(r),o[4].copy(i),o[5].copy(a),this}copy(e){let t=this.planes;for(let n=0;n<6;n++)t[n].copy(e.planes[n]);return this}setFromProjectionMatrix(e,t=te,n=!1){let r=this.planes,i=e.elements,a=i[0],o=i[1],s=i[2],c=i[3],l=i[4],u=i[5],d=i[6],f=i[7],p=i[8],m=i[9],h=i[10],g=i[11],_=i[12],v=i[13],y=i[14],b=i[15];if(r[0].setComponents(c-a,f-l,g-p,b-_).normalize(),r[1].setComponents(c+a,f+l,g+p,b+_).normalize(),r[2].setComponents(c+o,f+u,g+m,b+v).normalize(),r[3].setComponents(c-o,f-u,g-m,b-v).normalize(),n)r[4].setComponents(s,d,h,y).normalize(),r[5].setComponents(c-s,f-d,g-h,b-y).normalize();else if(r[4].setComponents(c-s,f-d,g-h,b-y).normalize(),t===2e3)r[5].setComponents(c+s,f+d,g+h,b+y).normalize();else if(t===2001)r[5].setComponents(s,d,h,y).normalize();else throw Error(`THREE.Frustum.setFromProjectionMatrix(): Invalid coordinate system: `+t);return this}intersectsObject(e){if(e.boundingSphere!==void 0)e.boundingSphere===null&&e.computeBoundingSphere(),Fr.copy(e.boundingSphere).applyMatrix4(e.matrixWorld);else{let t=e.geometry;t.boundingSphere===null&&t.computeBoundingSphere(),Fr.copy(t.boundingSphere).applyMatrix4(e.matrixWorld)}return this.intersectsSphere(Fr)}intersectsSprite(e){return Fr.center.set(0,0,0),Fr.radius=.7071067811865476+Ir.distanceTo(e.center),Fr.applyMatrix4(e.matrixWorld),this.intersectsSphere(Fr)}intersectsSphere(e){let t=this.planes,n=e.center,r=-e.radius;for(let e=0;e<6;e++)if(t[e].distanceToPoint(n)<r)return!1;return!0}intersectsBox(e){let t=this.planes;for(let n=0;n<6;n++){let r=t[n];if(Lr.x=r.normal.x>0?e.max.x:e.min.x,Lr.y=r.normal.y>0?e.max.y:e.min.y,Lr.z=r.normal.z>0?e.max.z:e.min.z,r.distanceToPoint(Lr)<0)return!1}return!0}containsPoint(e){let t=this.planes;for(let n=0;n<6;n++)if(t[n].distanceToPoint(e)<0)return!1;return!0}clone(){return new this.constructor().copy(this)}},zr=new rt,Br=class e{constructor(){this.coordinateSystem=te,this._frustums=[],this._count=0}setFromArrayCamera(e){let t=e.cameras,n=this._frustums;for(let e=0;e<t.length;e++){let r=t[e];zr.multiplyMatrices(r.projectionMatrix,r.matrixWorldInverse),n[e]===void 0&&(n[e]=new Rr),n[e].setFromProjectionMatrix(zr,r.coordinateSystem,r.reversedDepth)}return this._count=t.length,this}getFrustum(e){return this._frustums[e]}intersectsObject(e){let t=this._frustums;for(let n=0;n<this._count;n++)if(t[n].intersectsObject(e))return!0;return!1}intersectsSprite(e){let t=this._frustums;for(let n=0;n<this._count;n++)if(t[n].intersectsSprite(e))return!0;return!1}intersectsSphere(e){let t=this._frustums;for(let n=0;n<this._count;n++)if(t[n].intersectsSphere(e))return!0;return!1}intersectsBox(e){let t=this._frustums;for(let n=0;n<this._count;n++)if(t[n].intersectsBox(e))return!0;return!1}containsPoint(e){let t=this._frustums;for(let n=0;n<this._count;n++)if(t[n].containsPoint(e))return!0;return!1}copy(e){this.coordinateSystem=e.coordinateSystem;let t=this._frustums,n=e._frustums;for(let r=0;r<e._count;r++)t[r]===void 0&&(t[r]=new Rr),t[r].copy(n[r]);return this._count=e._count,this}clone(){return new e().copy(this)}},Vr=class extends Wn{constructor(e){super(),this.isLineBasicMaterial=!0,this.type=`LineBasicMaterial`,this.color=new q(0xffffff),this.map=null,this.linewidth=1,this.linecap=`round`,this.linejoin=`round`,this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.linewidth=e.linewidth,this.linecap=e.linecap,this.linejoin=e.linejoin,this.fog=e.fog,this}},Hr=new W,Ur=new W,Wr=new rt,Gr=new dr,Kr=new En,qr=new W,Jr=new W,Yr=class extends At{constructor(e=new Pn,t=new Vr){super(),this.isLine=!0,this.type=`Line`,this.geometry=e,this.material=t,this.morphTargetDictionary=void 0,this.morphTargetInfluences=void 0,this.updateMorphTargets()}copy(e,t){return super.copy(e,t),this.morphTargetInfluences=e.morphTargetInfluences===void 0?void 0:e.morphTargetInfluences.slice(),this.morphTargetDictionary=e.morphTargetDictionary===void 0?void 0:Object.assign({},e.morphTargetDictionary),this.material=Array.isArray(e.material)?e.material.slice():e.material,this.geometry=e.geometry,this}computeLineDistances(){let e=this.geometry;if(e.index===null){let t=e.attributes.position,n=[0];for(let e=1,r=t.count;e<r;e++)Hr.fromBufferAttribute(t,e-1),Ur.fromBufferAttribute(t,e),n[e]=n[e-1],n[e]+=Hr.distanceTo(Ur);e.setAttribute(`lineDistance`,new Sn(n,1))}else L(`Line.computeLineDistances(): Computation only possible with non-indexed BufferGeometry.`);return this}intersectsFrustum(e){return e.intersectsObject(this)}raycast(e,t){let n=this.geometry,r=this.matrixWorld,i=e.params.Line.threshold,a=n.drawRange;if(n.boundingSphere===null&&n.computeBoundingSphere(),Kr.copy(n.boundingSphere),Kr.applyMatrix4(r),Kr.radius+=i,e.ray.intersectsSphere(Kr)===!1)return;Wr.copy(r).invert(),Gr.copy(e.ray).applyMatrix4(Wr);let o=i/((this.scale.x+this.scale.y+this.scale.z)/3),s=o*o,c=this.isLineSegments?2:1,l=n.index,u=n.attributes.position;if(l!==null){let n=Math.max(0,a.start),r=Math.min(l.count,a.start+a.count);for(let i=n,a=r-1;i<a;i+=c){let n=l.getX(i),r=l.getX(i+1),a=Xr(this,e,Gr,s,n,r,i);a&&t.push(a)}if(this.isLineLoop){let i=l.getX(r-1),a=l.getX(n),o=Xr(this,e,Gr,s,i,a,r-1);o&&t.push(o)}}else{let n=Math.max(0,a.start),r=Math.min(u.count,a.start+a.count);for(let i=n,a=r-1;i<a;i+=c){let n=Xr(this,e,Gr,s,i,i+1,i);n&&t.push(n)}if(this.isLineLoop){let i=Xr(this,e,Gr,s,r-1,n,r-1);i&&t.push(i)}}}updateMorphTargets(){let e=this.geometry.morphAttributes,t=Object.keys(e);if(t.length>0){let n=e[t[0]];if(n!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let e=0,t=n.length;e<t;e++){let t=n[e].name||String(e);this.morphTargetInfluences.push(0),this.morphTargetDictionary[t]=e}}}}};function Xr(e,t,n,r,i,a,o){let s=e.geometry.attributes.position;if(Hr.fromBufferAttribute(s,i),Ur.fromBufferAttribute(s,a),n.distanceSqToSegment(Hr,Ur,qr,Jr)>r)return;qr.applyMatrix4(e.matrixWorld);let c=t.ray.origin.distanceTo(qr);if(!(c<t.near||c>t.far))return{distance:c,point:Jr.clone().applyMatrix4(e.matrixWorld),index:o,face:null,faceIndex:null,barycoord:null,object:e}}var Zr=new W,Qr=new W,$r=class extends Yr{constructor(e,t){super(e,t),this.isLineSegments=!0,this.type=`LineSegments`}computeLineDistances(){let e=this.geometry;if(e.index===null){let t=e.attributes.position,n=[];for(let e=0,r=t.count;e<r;e+=2)Zr.fromBufferAttribute(t,e),Qr.fromBufferAttribute(t,e+1),n[e]=e===0?0:n[e-1],n[e+1]=n[e]+Zr.distanceTo(Qr);e.setAttribute(`lineDistance`,new Sn(n,1))}else L(`LineSegments.computeLineDistances(): Computation only possible with non-indexed BufferGeometry.`);return this}},ei=class extends Wn{constructor(e){super(),this.isPointsMaterial=!0,this.type=`PointsMaterial`,this.color=new q(0xffffff),this.map=null,this.alphaMap=null,this.size=1,this.sizeAttenuation=!0,this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.alphaMap=e.alphaMap,this.size=e.size,this.sizeAttenuation=e.sizeAttenuation,this.fog=e.fog,this}},ti=new rt,ni=new dr,ri=new En,ii=new W,ai=class extends At{constructor(e=new Pn,t=new ei){super(),this.isPoints=!0,this.type=`Points`,this.geometry=e,this.material=t,this.morphTargetDictionary=void 0,this.morphTargetInfluences=void 0,this.updateMorphTargets()}copy(e,t){return super.copy(e,t),this.morphTargetInfluences=e.morphTargetInfluences===void 0?void 0:e.morphTargetInfluences.slice(),this.morphTargetDictionary=e.morphTargetDictionary===void 0?void 0:Object.assign({},e.morphTargetDictionary),this.material=Array.isArray(e.material)?e.material.slice():e.material,this.geometry=e.geometry,this}intersectsFrustum(e){return e.intersectsObject(this)}raycast(e,t){let n=this.geometry,r=this.matrixWorld,i=e.params.Points.threshold,a=n.drawRange;if(n.boundingSphere===null&&n.computeBoundingSphere(),ri.copy(n.boundingSphere),ri.applyMatrix4(r),ri.radius+=i,e.ray.intersectsSphere(ri)===!1)return;ti.copy(r).invert(),ni.copy(e.ray).applyMatrix4(ti);let o=i/((this.scale.x+this.scale.y+this.scale.z)/3),s=o*o,c=n.index,l=n.attributes.position;if(c!==null){let n=Math.max(0,a.start),i=Math.min(c.count,a.start+a.count);for(let a=n,o=i;a<o;a++){let n=c.getX(a);ii.fromBufferAttribute(l,n),oi(ii,n,s,r,e,t,this)}}else{let n=Math.max(0,a.start),i=Math.min(l.count,a.start+a.count);for(let a=n,o=i;a<o;a++)ii.fromBufferAttribute(l,a),oi(ii,a,s,r,e,t,this)}}updateMorphTargets(){let e=this.geometry.morphAttributes,t=Object.keys(e);if(t.length>0){let n=e[t[0]];if(n!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let e=0,t=n.length;e<t;e++){let t=n[e].name||String(e);this.morphTargetInfluences.push(0),this.morphTargetDictionary[t]=e}}}}};function oi(e,t,n,r,i,a,o){let s=ni.distanceSqToPoint(e);if(s<n){let n=new W;ni.closestPointToPoint(e,n),n.applyMatrix4(r);let c=i.ray.origin.distanceTo(n);if(c<i.near||c>i.far)return;a.push({distance:c,distanceToRay:Math.sqrt(s),point:n,index:t,face:null,faceIndex:null,barycoord:null,object:o})}}var si=class extends Ze{constructor(e=[],t=301,n,r,i,a,o,s,c,l){super(e,t,n,r,i,a,o,s,c,l),this.isCubeTexture=!0,this.flipY=!1}get images(){return this.image}set images(e){this.image=e}},ci=class extends Ze{constructor(e,t,n,r,i,a,o,s,c){super(e,t,n,r,i,a,o,s,c),this.isCanvasTexture=!0,this.needsUpdate=!0}},li=class extends Ze{constructor(e,t,n=c,i,a,o,s=r,l=r,u,d=h,f=1){if(d!==1026&&d!==1027)throw Error(`THREE.DepthTexture: format must be either THREE.DepthFormat or THREE.DepthStencilFormat`);super({width:e,height:t,depth:f},i,a,o,s,l,d,n,u),this.isDepthTexture=!0,this.flipY=!1,this.generateMipmaps=!1,this.compareFunction=null}copy(e){return super.copy(e),this.source=new qe(Object.assign({},e.image)),this.compareFunction=e.compareFunction,this}toJSON(e){let t=super.toJSON(e);return t.compareFunction=this.compareFunction,t}},ui=class extends li{constructor(e,t=c,n=301,i,a,o=r,s=r,l,u=h){let d={width:e,height:e,depth:1},f=[d,d,d,d,d,d];super(e,e,t,n,i,a,o,s,l,u),this.image=f,this.isCubeDepthTexture=!0,this.isCubeTexture=!0}get images(){return this.image}set images(e){this.image=e}},di=class extends Ze{constructor(e=null){super(),this.sourceTexture=e,this.isExternalTexture=!0}copy(e){return super.copy(e),this.sourceTexture=e.sourceTexture,this}},X=class e extends Pn{constructor(e=1,t=1,n=1,r=1,i=1,a=1){super(),this.type=`BoxGeometry`,this.parameters={width:e,height:t,depth:n,widthSegments:r,heightSegments:i,depthSegments:a};let o=this;r=Math.floor(r),i=Math.floor(i),a=Math.floor(a);let s=[],c=[],l=[],u=[],d=0,f=0;p(`z`,`y`,`x`,-1,-1,n,t,e,a,i,0),p(`z`,`y`,`x`,1,-1,n,t,-e,a,i,1),p(`x`,`z`,`y`,1,1,e,n,t,r,a,2),p(`x`,`z`,`y`,1,-1,e,n,-t,r,a,3),p(`x`,`y`,`z`,1,-1,e,t,n,r,i,4),p(`x`,`y`,`z`,-1,-1,e,t,-n,r,i,5),this.setIndex(s),this.setAttribute(`position`,new Sn(c,3)),this.setAttribute(`normal`,new Sn(l,3)),this.setAttribute(`uv`,new Sn(u,2));function p(e,t,n,r,i,a,p,m,h,g,_){let v=a/h,y=p/g,b=a/2,x=p/2,S=m/2,C=h+1,w=g+1,T=0,E=0,D=new W;for(let a=0;a<w;a++){let o=a*y-x;for(let s=0;s<C;s++)D[e]=(s*v-b)*r,D[t]=o*i,D[n]=S,c.push(D.x,D.y,D.z),D[e]=0,D[t]=0,D[n]=m>0?1:-1,l.push(D.x,D.y,D.z),u.push(s/h),u.push(1-a/g),T+=1}for(let e=0;e<g;e++)for(let t=0;t<h;t++){let n=d+t+C*e,r=d+t+C*(e+1),i=d+(t+1)+C*(e+1),a=d+(t+1)+C*e;s.push(n,r,a),s.push(r,i,a),E+=6}o.addGroup(f,E,_),f+=E,d+=T}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(t){return new e(t.width,t.height,t.depth,t.widthSegments,t.heightSegments,t.depthSegments)}},fi=class e extends Pn{constructor(e=1,t=32,n=0,r=Math.PI*2){super(),this.type=`CircleGeometry`,this.parameters={radius:e,segments:t,thetaStart:n,thetaLength:r},t=Math.max(3,t);let i=[],a=[],o=[],s=[],c=new W,l=new U;a.push(0,0,0),o.push(0,0,1),s.push(.5,.5);for(let i=0,u=3;i<=t;i++,u+=3){let d=n+i/t*r;c.x=e*Math.cos(d),c.y=e*Math.sin(d),a.push(c.x,c.y,c.z),o.push(0,0,1),l.x=(a[u]/e+1)/2,l.y=(a[u+1]/e+1)/2,s.push(l.x,l.y)}for(let e=1;e<=t;e++)i.push(e,e+1,0);this.setIndex(i),this.setAttribute(`position`,new Sn(a,3)),this.setAttribute(`normal`,new Sn(o,3)),this.setAttribute(`uv`,new Sn(s,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(t){return new e(t.radius,t.segments,t.thetaStart,t.thetaLength)}},pi=class e extends Pn{constructor(e=1,t=1,n=1,r=32,i=1,a=!1,o=0,s=Math.PI*2){super(),this.type=`CylinderGeometry`,this.parameters={radiusTop:e,radiusBottom:t,height:n,radialSegments:r,heightSegments:i,openEnded:a,thetaStart:o,thetaLength:s};let c=this;r=Math.floor(r),i=Math.floor(i);let l=[],u=[],d=[],f=[],p=0,m=[],h=n/2,g=0;_(),a===!1&&(e>0&&v(!0),t>0&&v(!1)),this.setIndex(l),this.setAttribute(`position`,new Sn(u,3)),this.setAttribute(`normal`,new Sn(d,3)),this.setAttribute(`uv`,new Sn(f,2));function _(){let a=new W,_=new W,v=0,y=(t-e)/n;for(let c=0;c<=i;c++){let l=[],g=c/i,v=g*(t-e)+e;for(let e=0;e<=r;e++){let t=e/r,i=t*s+o,c=Math.sin(i),m=Math.cos(i);_.x=v*c,_.y=-g*n+h,_.z=v*m,u.push(_.x,_.y,_.z),a.set(c,y,m).normalize(),d.push(a.x,a.y,a.z),f.push(t,1-g),l.push(p++)}m.push(l)}for(let n=0;n<r;n++)for(let r=0;r<i;r++){let a=m[r][n],o=m[r+1][n],s=m[r+1][n+1],c=m[r][n+1];(e>0||r!==0)&&(l.push(a,o,c),v+=3),(t>0||r!==i-1)&&(l.push(o,s,c),v+=3)}c.addGroup(g,v,0),g+=v}function v(n){let i=p,a=new U,m=new W,_=0,v=n===!0?e:t,y=n===!0?1:-1;for(let e=1;e<=r;e++)u.push(0,h*y,0),d.push(0,y,0),f.push(.5,.5),p++;let b=p;for(let e=0;e<=r;e++){let t=e/r*s+o,n=Math.cos(t),i=Math.sin(t);m.x=v*i,m.y=h*y,m.z=v*n,u.push(m.x,m.y,m.z),d.push(0,y,0),a.x=n*.5+.5,a.y=i*.5*y+.5,f.push(a.x,a.y),p++}for(let e=0;e<r;e++){let t=i+e,r=b+e;n===!0?l.push(r,r+1,t):l.push(r+1,r,t),_+=3}c.addGroup(g,_,n===!0?1:2),g+=_}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(t){return new e(t.radiusTop,t.radiusBottom,t.height,t.radialSegments,t.heightSegments,t.openEnded,t.thetaStart,t.thetaLength)}},mi=class e extends pi{constructor(e=1,t=1,n=32,r=1,i=!1,a=0,o=Math.PI*2){super(0,e,t,n,r,i,a,o),this.type=`ConeGeometry`,this.parameters={radius:e,height:t,radialSegments:n,heightSegments:r,openEnded:i,thetaStart:a,thetaLength:o}}static fromJSON(t){return new e(t.radius,t.height,t.radialSegments,t.heightSegments,t.openEnded,t.thetaStart,t.thetaLength)}},hi=class{constructor(){this.type=`Curve`,this.arcLengthDivisions=200,this.needsUpdate=!1,this.cacheArcLengths=null}getPoint(){L(`Curve: .getPoint() not implemented.`)}getPointAt(e,t){let n=this.getUtoTmapping(e);return this.getPoint(n,t)}getPoints(e=5){let t=[];for(let n=0;n<=e;n++)t.push(this.getPoint(n/e));return t}getSpacedPoints(e=5){let t=[];for(let n=0;n<=e;n++)t.push(this.getPointAt(n/e));return t}getLength(){let e=this.getLengths();return e[e.length-1]}getLengths(e=this.arcLengthDivisions){if(this.cacheArcLengths&&this.cacheArcLengths.length===e+1&&!this.needsUpdate)return this.cacheArcLengths;this.needsUpdate=!1;let t=[],n,r=this.getPoint(0),i=0;t.push(0);for(let a=1;a<=e;a++)n=this.getPoint(a/e),i+=n.distanceTo(r),t.push(i),r=n;return this.cacheArcLengths=t,t}updateArcLengths(){this.needsUpdate=!0,this.getLengths()}getUtoTmapping(e,t=null){let n=this.getLengths(),r=0,i=n.length,a;a=t||e*n[i-1];let o=0,s=i-1,c;for(;o<=s;)if(r=Math.floor(o+(s-o)/2),c=n[r]-a,c<0)o=r+1;else if(c>0)s=r-1;else{s=r;break}if(r=s,n[r]===a)return r/(i-1);let l=n[r],u=n[r+1]-l,d=(a-l)/u;return(r+d)/(i-1)}getTangent(e,t){let n=1e-4,r=e-n,i=e+n;r<0&&(r=0),i>1&&(i=1);let a=this.getPoint(r),o=this.getPoint(i),s=t||(a.isVector2?new U:new W);return s.copy(o).sub(a).normalize(),s}getTangentAt(e,t){let n=this.getUtoTmapping(e);return this.getTangent(n,t)}computeFrenetFrames(e,t=!1){let n=new W,r=[],i=[],a=[],o=new W,s=new rt;for(let t=0;t<=e;t++){let n=t/e;r[t]=this.getTangentAt(n,new W)}i[0]=new W,a[0]=new W;let c=Number.MAX_VALUE,l=Math.abs(r[0].x),u=Math.abs(r[0].y),d=Math.abs(r[0].z);l<=c&&(c=l,n.set(1,0,0)),u<=c&&(c=u,n.set(0,1,0)),d<=c&&n.set(0,0,1),o.crossVectors(r[0],n).normalize(),i[0].crossVectors(r[0],o),a[0].crossVectors(r[0],i[0]);for(let t=1;t<=e;t++){if(i[t]=i[t-1].clone(),a[t]=a[t-1].clone(),o.crossVectors(r[t-1],r[t]),o.length()>2**-52){o.normalize();let e=Math.acos(V(r[t-1].dot(r[t]),-1,1));i[t].applyMatrix4(s.makeRotationAxis(o,e))}a[t].crossVectors(r[t],i[t])}if(t===!0){let t=Math.acos(V(i[0].dot(i[e]),-1,1));t/=e,r[0].dot(o.crossVectors(i[0],i[e]))>0&&(t=-t);for(let n=1;n<=e;n++)i[n].applyMatrix4(s.makeRotationAxis(r[n],t*n)),a[n].crossVectors(r[n],i[n])}return{tangents:r,normals:i,binormals:a}}clone(){return new this.constructor().copy(this)}copy(e){return this.arcLengthDivisions=e.arcLengthDivisions,this.cacheArcLengths=null,this}toJSON(){let e={metadata:{version:4.7,type:`Curve`,generator:`Curve.toJSON`}};return e.arcLengthDivisions=this.arcLengthDivisions,e.type=this.type,e}fromJSON(e){return this.arcLengthDivisions=e.arcLengthDivisions,this.cacheArcLengths=null,this}};function gi(){let e=0,t=0,n=0,r=0;function i(i,a,o,s){e=i,t=o,n=-3*i+3*a-2*o-s,r=2*i-2*a+o+s}return{initCatmullRom:function(e,t,n,r,a){i(t,n,a*(n-e),a*(r-t))},initNonuniformCatmullRom:function(e,t,n,r,a,o,s){let c=(t-e)/a-(n-e)/(a+o)+(n-t)/o,l=(n-t)/o-(r-t)/(o+s)+(r-n)/s;c*=o,l*=o,i(t,n,c,l)},calc:function(i){let a=i*i,o=a*i;return e+t*i+n*a+r*o}}}var _i=new W,vi=new W,yi=new gi,bi=new gi,xi=new gi,Si=class extends hi{constructor(e=[],t=!1,n=`centripetal`,r=.5){super(),this.isCatmullRomCurve3=!0,this.type=`CatmullRomCurve3`,this.points=e,this.closed=t,this.curveType=n,this.tension=r}getPoint(e,t=new W){let n=t,r=this.points,i=r.length,a=(i-+!this.closed)*e,o=Math.floor(a),s=a-o;this.closed?o+=o>0?0:(Math.floor(Math.abs(o)/i)+1)*i:s===0&&o===i-1&&(o=i-2,s=1);let c,l;this.closed||o>0?c=r[(o-1)%i]:(vi.subVectors(r[0],r[1]).add(r[0]),c=vi);let u=r[o%i],d=r[(o+1)%i];if(this.closed||o+2<i?l=r[(o+2)%i]:(_i.subVectors(r[i-1],r[i-2]).add(r[i-1]),l=_i),this.curveType===`centripetal`||this.curveType===`chordal`){let e=this.curveType===`chordal`?.5:.25,t=c.distanceToSquared(u)**+e,n=u.distanceToSquared(d)**+e,r=d.distanceToSquared(l)**+e;n<1e-4&&(n=1),t<1e-4&&(t=n),r<1e-4&&(r=n),yi.initNonuniformCatmullRom(c.x,u.x,d.x,l.x,t,n,r),bi.initNonuniformCatmullRom(c.y,u.y,d.y,l.y,t,n,r),xi.initNonuniformCatmullRom(c.z,u.z,d.z,l.z,t,n,r)}else this.curveType===`catmullrom`&&(yi.initCatmullRom(c.x,u.x,d.x,l.x,this.tension),bi.initCatmullRom(c.y,u.y,d.y,l.y,this.tension),xi.initCatmullRom(c.z,u.z,d.z,l.z,this.tension));return n.set(yi.calc(s),bi.calc(s),xi.calc(s)),n}copy(e){super.copy(e),this.points=[];for(let t=0,n=e.points.length;t<n;t++){let n=e.points[t];this.points.push(n.clone())}return this.closed=e.closed,this.curveType=e.curveType,this.tension=e.tension,this}toJSON(){let e=super.toJSON();e.points=[];for(let t=0,n=this.points.length;t<n;t++){let n=this.points[t];e.points.push(n.toArray())}return e.closed=this.closed,e.curveType=this.curveType,e.tension=this.tension,e}fromJSON(e){super.fromJSON(e),this.points=[];for(let t=0,n=e.points.length;t<n;t++){let n=e.points[t];this.points.push(new W().fromArray(n))}return this.closed=e.closed,this.curveType=e.curveType,this.tension=e.tension,this}};function Ci(e,t){let n=1-e;return n*n*t}function wi(e,t){return 2*(1-e)*e*t}function Ti(e,t){return e*e*t}function Ei(e,t,n,r){return Ci(e,t)+wi(e,n)+Ti(e,r)}var Di=class extends hi{constructor(e=new W,t=new W,n=new W){super(),this.isQuadraticBezierCurve3=!0,this.type=`QuadraticBezierCurve3`,this.v0=e,this.v1=t,this.v2=n}getPoint(e,t=new W){let n=t,r=this.v0,i=this.v1,a=this.v2;return n.set(Ei(e,r.x,i.x,a.x),Ei(e,r.y,i.y,a.y),Ei(e,r.z,i.z,a.z)),n}copy(e){return super.copy(e),this.v0.copy(e.v0),this.v1.copy(e.v1),this.v2.copy(e.v2),this}toJSON(){let e=super.toJSON();return e.v0=this.v0.toArray(),e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v0.fromArray(e.v0),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this}},Oi=class e extends Pn{constructor(e=[new U(0,-.5),new U(.5,0),new U(0,.5)],t=12,n=0,r=Math.PI*2){super(),this.type=`LatheGeometry`,this.parameters={points:e,segments:t,phiStart:n,phiLength:r},t=Math.floor(t),r=V(r,0,Math.PI*2);let i=[],a=[],o=[],s=[],c=[],l=1/t,u=new W,d=new U,f=new W,p=new W,m=new W,h=0,g=0;for(let t=0;t<=e.length-1;t++)switch(t){case 0:h=e[t+1].x-e[t].x,g=e[t+1].y-e[t].y,f.x=+g,f.y=-h,f.z=g*0,m.copy(f),f.normalize(),s.push(f.x,f.y,f.z);break;case e.length-1:m.normalize(),s.push(m.x,m.y,m.z);break;default:h=e[t+1].x-e[t].x,g=e[t+1].y-e[t].y,f.x=+g,f.y=-h,f.z=g*0,p.copy(f),f.x+=m.x,f.y+=m.y,f.z+=m.z,f.normalize(),s.push(f.x,f.y,f.z),m.copy(p)}for(let i=0;i<=t;i++){let f=n+i*l*r,p=Math.sin(f),m=Math.cos(f);for(let n=0;n<=e.length-1;n++){u.x=e[n].x*p,u.y=e[n].y,u.z=e[n].x*m,a.push(u.x,u.y,u.z),d.x=i/t,d.y=n/(e.length-1),o.push(d.x,d.y);let r=s[3*n+0]*p,l=s[3*n+1],f=s[3*n+0]*m;c.push(r,l,f)}}for(let n=0;n<t;n++)for(let t=0;t<e.length-1;t++){let r=t+n*e.length,a=r,o=r+e.length,s=r+e.length+1,c=r+1;i.push(a,o,c),i.push(s,c,o)}this.setIndex(i),this.setAttribute(`position`,new Sn(a,3)),this.setAttribute(`uv`,new Sn(o,2)),this.setAttribute(`normal`,new Sn(c,3))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(t){return new e(t.points,t.segments,t.phiStart,t.phiLength)}},ki=class e extends Pn{constructor(e=1,t=1,n=1,r=1){super(),this.type=`PlaneGeometry`,this.parameters={width:e,height:t,widthSegments:n,heightSegments:r};let i=e/2,a=t/2,o=Math.floor(n),s=Math.floor(r),c=o+1,l=s+1,u=e/o,d=t/s,f=[],p=[],m=[],h=[];for(let e=0;e<l;e++){let t=e*d-a;for(let n=0;n<c;n++){let r=n*u-i;p.push(r,-t,0),m.push(0,0,1),h.push(n/o),h.push(1-e/s)}}for(let e=0;e<s;e++)for(let t=0;t<o;t++){let n=t+c*e,r=t+c*(e+1),i=t+1+c*(e+1),a=t+1+c*e;f.push(n,r,a),f.push(r,i,a)}this.setIndex(f),this.setAttribute(`position`,new Sn(p,3)),this.setAttribute(`normal`,new Sn(m,3)),this.setAttribute(`uv`,new Sn(h,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(t){return new e(t.width,t.height,t.widthSegments,t.heightSegments)}},Ai=class e extends Pn{constructor(e=1,t=32,n=16,r=0,i=Math.PI*2,a=0,o=Math.PI){super(),this.type=`SphereGeometry`,this.parameters={radius:e,widthSegments:t,heightSegments:n,phiStart:r,phiLength:i,thetaStart:a,thetaLength:o},t=Math.max(3,Math.floor(t)),n=Math.max(2,Math.floor(n));let s=Math.min(a+o,Math.PI),c=0,l=[],u=new W,d=new W,f=[],p=[],m=[],h=[];for(let f=0;f<=n;f++){let g=[],_=f/n,v=a+_*o,y=e*Math.cos(v),b=Math.sqrt(e*e-y*y),x=0;f===0&&a===0?x=.5/t:f===n&&s===Math.PI&&(x=-.5/t);for(let e=0;e<=t;e++){let n=e/t,a=r+n*i;u.x=-b*Math.cos(a),u.y=y,u.z=b*Math.sin(a),p.push(u.x,u.y,u.z),d.copy(u).normalize(),m.push(d.x,d.y,d.z),h.push(n+x,1-_),g.push(c++)}l.push(g)}for(let e=0;e<n;e++)for(let r=0;r<t;r++){let t=l[e][r+1],i=l[e][r],o=l[e+1][r],c=l[e+1][r+1];(e!==0||a>0)&&f.push(t,i,c),(e!==n-1||s<Math.PI)&&f.push(i,o,c)}this.setIndex(f),this.setAttribute(`position`,new Sn(p,3)),this.setAttribute(`normal`,new Sn(m,3)),this.setAttribute(`uv`,new Sn(h,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(t){return new e(t.radius,t.widthSegments,t.heightSegments,t.phiStart,t.phiLength,t.thetaStart,t.thetaLength)}},ji=class e extends Pn{constructor(e=1,t=.4,n=12,r=48,i=Math.PI*2,a=0,o=Math.PI*2){super(),this.type=`TorusGeometry`,this.parameters={radius:e,tube:t,radialSegments:n,tubularSegments:r,arc:i,thetaStart:a,thetaLength:o},n=Math.floor(n),r=Math.floor(r);let s=[],c=[],l=[],u=[],d=new W,f=new W,p=new W;for(let s=0;s<=n;s++){let m=a+s/n*o;for(let a=0;a<=r;a++){let o=a/r*i;f.x=(e+t*Math.cos(m))*Math.cos(o),f.y=(e+t*Math.cos(m))*Math.sin(o),f.z=t*Math.sin(m),c.push(f.x,f.y,f.z),d.x=e*Math.cos(o),d.y=e*Math.sin(o),p.subVectors(f,d).normalize(),l.push(p.x,p.y,p.z),u.push(a/r),u.push(s/n)}}for(let e=1;e<=n;e++)for(let t=1;t<=r;t++){let n=(r+1)*e+t-1,i=(r+1)*(e-1)+t-1,a=(r+1)*(e-1)+t,o=(r+1)*e+t;s.push(n,i,o),s.push(i,a,o)}this.setIndex(s),this.setAttribute(`position`,new Sn(c,3)),this.setAttribute(`normal`,new Sn(l,3)),this.setAttribute(`uv`,new Sn(u,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(t){return new e(t.radius,t.tube,t.radialSegments,t.tubularSegments,t.arc,t.thetaStart,t.thetaLength)}};function Mi(e){let t={};for(let n in e){t[n]={};for(let r in e[n]){let i=e[n][r];if(Pi(i))i.isRenderTargetTexture?(L(`UniformsUtils: Textures of render targets cannot be cloned via cloneUniforms() or mergeUniforms().`),t[n][r]=null):t[n][r]=i.clone();else if(Array.isArray(i)){if(Pi(i[0])){let e=[];for(let t=0,n=i.length;t<n;t++)e[t]=i[t].clone();t[n][r]=e}else t[n][r]=i.slice()}else t[n][r]=i}}return t}function Ni(e){let t={};for(let n=0;n<e.length;n++){let r=Mi(e[n]);for(let e in r)t[e]=r[e]}return t}function Pi(e){return e&&(e.isColor||e.isMatrix3||e.isMatrix4||e.isVector2||e.isVector3||e.isVector4||e.isTexture||e.isQuaternion)}function Fi(e){let t=[];for(let n=0;n<e.length;n++)t.push(e[n].clone());return t}function Z(e){let t=e.getRenderTarget();return t===null?e.outputColorSpace:t.isXRRenderTarget===!0?t.texture.colorSpace:He.workingColorSpace}var Ii={clone:Mi,merge:Ni},Li=`void main() {
	gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}`,Ri=`void main() {
	gl_FragColor = vec4( 1.0, 0.0, 0.0, 1.0 );
}`,zi=class extends Wn{constructor(e){super(),this.isShaderMaterial=!0,this.type=`ShaderMaterial`,this.defines={},this.uniforms={},this.uniformsGroups=[],this.vertexShader=Li,this.fragmentShader=Ri,this.linewidth=1,this.wireframe=!1,this.wireframeLinewidth=1,this.fog=!1,this.lights=!1,this.clipping=!1,this.forceSinglePass=!0,this.extensions={clipCullDistance:!1,multiDraw:!1},this.defaultAttributeValues={color:[1,1,1],uv:[0,0],uv1:[0,0]},this.index0AttributeName=void 0,this.uniformsNeedUpdate=!1,this.glslVersion=null,e!==void 0&&this.setValues(e)}copy(e){return super.copy(e),this.fragmentShader=e.fragmentShader,this.vertexShader=e.vertexShader,this.uniforms=Mi(e.uniforms),this.uniformsGroups=Fi(e.uniformsGroups),this.defines=Object.assign({},e.defines),this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.fog=e.fog,this.lights=e.lights,this.clipping=e.clipping,this.extensions=Object.assign({},e.extensions),this.glslVersion=e.glslVersion,this.defaultAttributeValues=Object.assign({},e.defaultAttributeValues),this.index0AttributeName=e.index0AttributeName,this.uniformsNeedUpdate=e.uniformsNeedUpdate,this}toJSON(e){let t=super.toJSON(e);t.glslVersion=this.glslVersion,t.uniforms={};for(let n in this.uniforms){let r=this.uniforms[n].value;r&&r.isTexture?t.uniforms[n]={type:`t`,value:r.toJSON(e).uuid}:r&&r.isColor?t.uniforms[n]={type:`c`,value:r.getHex()}:r&&r.isVector2?t.uniforms[n]={type:`v2`,value:r.toArray()}:r&&r.isVector3?t.uniforms[n]={type:`v3`,value:r.toArray()}:r&&r.isVector4?t.uniforms[n]={type:`v4`,value:r.toArray()}:r&&r.isMatrix3?t.uniforms[n]={type:`m3`,value:r.toArray()}:r&&r.isMatrix4?t.uniforms[n]={type:`m4`,value:r.toArray()}:t.uniforms[n]={value:r}}Object.keys(this.defines).length>0&&(t.defines=this.defines),t.vertexShader=this.vertexShader,t.fragmentShader=this.fragmentShader,t.lights=this.lights,t.clipping=this.clipping;let n={};for(let e in this.extensions)this.extensions[e]===!0&&(n[e]=!0);return Object.keys(n).length>0&&(t.extensions=n),t}fromJSON(e,t){if(super.fromJSON(e,t),e.uniforms!==void 0)for(let n in e.uniforms){let r=e.uniforms[n];switch(this.uniforms[n]={},r.type){case`t`:this.uniforms[n].value=t[r.value]||null;break;case`c`:this.uniforms[n].value=new q().setHex(r.value);break;case`v2`:this.uniforms[n].value=new U().fromArray(r.value);break;case`v3`:this.uniforms[n].value=new W().fromArray(r.value);break;case`v4`:this.uniforms[n].value=new Qe().fromArray(r.value);break;case`m3`:this.uniforms[n].value=new Re().fromArray(r.value);break;case`m4`:this.uniforms[n].value=new rt().fromArray(r.value);break;default:this.uniforms[n].value=r.value}}if(e.defines!==void 0&&(this.defines=e.defines),e.vertexShader!==void 0&&(this.vertexShader=e.vertexShader),e.fragmentShader!==void 0&&(this.fragmentShader=e.fragmentShader),e.glslVersion!==void 0&&(this.glslVersion=e.glslVersion),e.extensions!==void 0)for(let t in e.extensions)this.extensions[t]=e.extensions[t];return e.lights!==void 0&&(this.lights=e.lights),e.clipping!==void 0&&(this.clipping=e.clipping),this}},Bi=class extends zi{constructor(e){super(e),this.isRawShaderMaterial=!0,this.type=`RawShaderMaterial`}},Vi=class extends Wn{constructor(e){super(),this.isMeshStandardMaterial=!0,this.type=`MeshStandardMaterial`,this.defines={STANDARD:``},this.color=new q(0xffffff),this.roughness=1,this.metalness=0,this.map=null,this.lightMap=null,this.lightMapIntensity=1,this.aoMap=null,this.aoMapIntensity=1,this.emissive=new q(0),this.emissiveIntensity=1,this.emissiveMap=null,this.bumpMap=null,this.bumpScale=1,this.normalMap=null,this.normalMapType=0,this.normalScale=new U(1,1),this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.roughnessMap=null,this.metalnessMap=null,this.alphaMap=null,this.envMap=null,this.envMapRotation=new pt,this.envMapIntensity=1,this.wireframe=!1,this.wireframeLinewidth=1,this.wireframeLinecap=`round`,this.wireframeLinejoin=`round`,this.flatShading=!1,this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.defines={STANDARD:``},this.color.copy(e.color),this.roughness=e.roughness,this.metalness=e.metalness,this.map=e.map,this.lightMap=e.lightMap,this.lightMapIntensity=e.lightMapIntensity,this.aoMap=e.aoMap,this.aoMapIntensity=e.aoMapIntensity,this.emissive.copy(e.emissive),this.emissiveMap=e.emissiveMap,this.emissiveIntensity=e.emissiveIntensity,this.bumpMap=e.bumpMap,this.bumpScale=e.bumpScale,this.normalMap=e.normalMap,this.normalMapType=e.normalMapType,this.normalScale.copy(e.normalScale),this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this.roughnessMap=e.roughnessMap,this.metalnessMap=e.metalnessMap,this.alphaMap=e.alphaMap,this.envMap=e.envMap,this.envMapRotation.copy(e.envMapRotation),this.envMapIntensity=e.envMapIntensity,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.wireframeLinecap=e.wireframeLinecap,this.wireframeLinejoin=e.wireframeLinejoin,this.flatShading=e.flatShading,this.fog=e.fog,this}},Hi=class extends Vi{constructor(e){super(),this.isMeshPhysicalMaterial=!0,this.defines={STANDARD:``,PHYSICAL:``},this.type=`MeshPhysicalMaterial`,this.anisotropyRotation=0,this.anisotropyMap=null,this.clearcoatMap=null,this.clearcoatRoughness=0,this.clearcoatRoughnessMap=null,this.clearcoatNormalScale=new U(1,1),this.clearcoatNormalMap=null,this.diffuseRoughnessMap=null,this.ior=1.5,Object.defineProperty(this,"reflectivity",{get:function(){return V(2.5*(this.ior-1)/(this.ior+1),0,1)},set:function(e){this.ior=(1+.4*e)/(1-.4*e)}}),this.iridescenceMap=null,this.iridescenceIOR=1.3,this.iridescenceThicknessMinimum=100,this.iridescenceThicknessMaximum=400,this.iridescenceThicknessMap=null,this.sheenColor=new q(0),this.sheenColorMap=null,this.sheenRoughness=1,this.sheenRoughnessMap=null,this.transmissionMap=null,this.thickness=0,this.thicknessMap=null,this.attenuationDistance=1/0,this.attenuationColor=new q(1,1,1),this.specularIntensity=1,this.specularIntensityMap=null,this.specularColor=new q(1,1,1),this.specularColorMap=null,this._anisotropy=0,this._clearcoat=0,this._diffuseRoughness=0,this._dispersion=0,this._iridescence=0,this._retroreflectivity=0,this._sheen=0,this._transmission=0,this.setValues(e)}get anisotropy(){return this._anisotropy}set anisotropy(e){this._anisotropy>0!=e>0&&this.version++,this._anisotropy=e}get clearcoat(){return this._clearcoat}set clearcoat(e){this._clearcoat>0!=e>0&&this.version++,this._clearcoat=e}get diffuseRoughness(){return this._diffuseRoughness}set diffuseRoughness(e){this._diffuseRoughness>0!=e>0&&this.version++,this._diffuseRoughness=e}get iridescence(){return this._iridescence}set iridescence(e){this._iridescence>0!=e>0&&this.version++,this._iridescence=e}get dispersion(){return this._dispersion}set dispersion(e){this._dispersion>0!=e>0&&this.version++,this._dispersion=e}get retroreflectivity(){return this._retroreflectivity}set retroreflectivity(e){this._retroreflectivity>0!=e>0&&this.version++,this._retroreflectivity=e}get sheen(){return this._sheen}set sheen(e){this._sheen>0!=e>0&&this.version++,this._sheen=e}get transmission(){return this._transmission}set transmission(e){this._transmission>0!=e>0&&this.version++,this._transmission=e}get iridescenceThicknessRange(){return z(`MeshPhysicalMaterial: The "iridescenceThicknessRange" property has been replaced by "iridescenceThicknessMinimum" and "iridescenceThicknessMaximum".`),[this.iridescenceThicknessMinimum,this.iridescenceThicknessMaximum]}set iridescenceThicknessRange(e){z(`MeshPhysicalMaterial: The "iridescenceThicknessRange" property has been replaced by "iridescenceThicknessMinimum" and "iridescenceThicknessMaximum".`),this.iridescenceThicknessMinimum=e[0],this.iridescenceThicknessMaximum=e[1]}copy(e){return super.copy(e),this.defines={STANDARD:``,PHYSICAL:``},this.anisotropy=e.anisotropy,this.anisotropyRotation=e.anisotropyRotation,this.anisotropyMap=e.anisotropyMap,this.clearcoat=e.clearcoat,this.clearcoatMap=e.clearcoatMap,this.clearcoatRoughness=e.clearcoatRoughness,this.clearcoatRoughnessMap=e.clearcoatRoughnessMap,this.clearcoatNormalMap=e.clearcoatNormalMap,this.clearcoatNormalScale.copy(e.clearcoatNormalScale),this.diffuseRoughness=e.diffuseRoughness,this.diffuseRoughnessMap=e.diffuseRoughnessMap,this.dispersion=e.dispersion,this.ior=e.ior,this.iridescence=e.iridescence,this.iridescenceMap=e.iridescenceMap,this.iridescenceIOR=e.iridescenceIOR,this.iridescenceThicknessMinimum=e.iridescenceThicknessMinimum,this.iridescenceThicknessMaximum=e.iridescenceThicknessMaximum,this.iridescenceThicknessMap=e.iridescenceThicknessMap,this.retroreflectivity=e.retroreflectivity,this.sheen=e.sheen,this.sheenColor.copy(e.sheenColor),this.sheenColorMap=e.sheenColorMap,this.sheenRoughness=e.sheenRoughness,this.sheenRoughnessMap=e.sheenRoughnessMap,this.transmission=e.transmission,this.transmissionMap=e.transmissionMap,this.thickness=e.thickness,this.thicknessMap=e.thicknessMap,this.attenuationDistance=e.attenuationDistance,this.attenuationColor.copy(e.attenuationColor),this.specularIntensity=e.specularIntensity,this.specularIntensityMap=e.specularIntensityMap,this.specularColor.copy(e.specularColor),this.specularColorMap=e.specularColorMap,this}},Ui=class extends Wn{constructor(e){super(),this.isMeshDepthMaterial=!0,this.type=`MeshDepthMaterial`,this.depthPacking=3200,this.map=null,this.alphaMap=null,this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.wireframe=!1,this.wireframeLinewidth=1,this.setValues(e)}copy(e){return super.copy(e),this.depthPacking=e.depthPacking,this.map=e.map,this.alphaMap=e.alphaMap,this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this}},Wi=class extends Wn{constructor(e){super(),this.isMeshDistanceMaterial=!0,this.type=`MeshDistanceMaterial`,this.map=null,this.alphaMap=null,this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.setValues(e)}copy(e){return super.copy(e),this.map=e.map,this.alphaMap=e.alphaMap,this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this}};function Gi(e,t){return!e||e.constructor===t?e:typeof t.BYTES_PER_ELEMENT==`number`?new t(e):Array.prototype.slice.call(e)}function Ki(e){return e!==void 0&&e.inTangents!==void 0&&e.outTangents!==void 0}var qi=class{constructor(e,t,n,r){this.parameterPositions=e,this._cachedIndex=0,this.resultBuffer=r===void 0?new t.constructor(n):r,this.sampleValues=t,this.valueSize=n,this.settings=null,this.DefaultSettings_={}}evaluate(e){let t=this.parameterPositions,n=this._cachedIndex,r=t[n],i=t[n-1];e:{t:{let a;n:{r:if(!(e<r)){for(let a=n+2;;){if(r===void 0){if(e<i)break r;return n=t.length,this._cachedIndex=n,this.copySampleValue_(n-1)}if(n===a)break;if(i=r,r=t[++n],e<r)break t}a=t.length;break n}if(!(e>=i)){let o=t[1];e<o&&(n=2,i=o);for(let a=n-2;;){if(i===void 0)return this._cachedIndex=0,this.copySampleValue_(0);if(n===a)break;if(r=i,i=t[--n-1],e>=i)break t}a=n,n=0;break n}break e}for(;n<a;){let r=n+a>>>1;e<t[r]?a=r:n=r+1}if(r=t[n],i=t[n-1],i===void 0)return this._cachedIndex=0,this.copySampleValue_(0);if(r===void 0)return n=t.length,this._cachedIndex=n,this.copySampleValue_(n-1)}this._cachedIndex=n,this.intervalChanged_(n,i,r)}return this.interpolate_(n,i,e,r)}getSettings_(){return this.settings||this.DefaultSettings_}copySampleValue_(e){let t=this.resultBuffer,n=this.sampleValues,r=this.valueSize,i=e*r;for(let e=0;e!==r;++e)t[e]=n[i+e];return t}interpolate_(){throw Error(`THREE.Interpolant: Call to abstract method.`)}intervalChanged_(){}},Ji=class extends qi{constructor(e,t,n,r){super(e,t,n,r),this._weightPrev=-0,this._offsetPrev=-0,this._weightNext=-0,this._offsetNext=-0,this.DefaultSettings_={endingStart:E,endingEnd:E}}intervalChanged_(e,t,n){let r=this.parameterPositions,i=e-2,a=e+1,o=r[i],s=r[a];if(o===void 0)switch(this.getSettings_().endingStart){case D:i=e,o=2*t-n;break;case O:i=r.length-2,o=t+r[i]-r[i+1];break;default:i=e,o=n}if(s===void 0)switch(this.getSettings_().endingEnd){case D:a=e,s=2*n-t;break;case O:a=1,s=n+r[1]-r[0];break;default:a=e-1,s=t}let c=(n-t)*.5,l=this.valueSize;this._weightPrev=c/(t-o),this._weightNext=c/(s-n),this._offsetPrev=i*l,this._offsetNext=a*l}interpolate_(e,t,n,r){let i=this.resultBuffer,a=this.sampleValues,o=this.valueSize,s=e*o,c=s-o,l=this._offsetPrev,u=this._offsetNext,d=this._weightPrev,f=this._weightNext,p=(n-t)/(r-t),m=p*p,h=m*p,g=-d*h+2*d*m-d*p,_=(1+d)*h+(-1.5-2*d)*m+(-.5+d)*p+1,v=(-1-f)*h+(1.5+f)*m+.5*p,y=f*h-f*m;for(let e=0;e!==o;++e)i[e]=g*a[l+e]+_*a[c+e]+v*a[s+e]+y*a[u+e];return i}},Yi=class extends qi{constructor(e,t,n,r){super(e,t,n,r)}interpolate_(e,t,n,r){let i=this.resultBuffer,a=this.sampleValues,o=this.valueSize,s=e*o,c=s-o,l=(n-t)/(r-t),u=1-l;for(let e=0;e!==o;++e)i[e]=a[c+e]*u+a[s+e]*l;return i}},Xi=class extends qi{constructor(e,t,n,r){super(e,t,n,r)}interpolate_(e){return this.copySampleValue_(e-1)}},Zi=class extends qi{interpolate_(e,t,n,r){let i=this.resultBuffer,a=this.sampleValues,o=this.valueSize,s=e*o,c=s-o,l=this.inTangents,u=this.outTangents;if(!l||!u){let e=(n-t)/(r-t),l=1-e;for(let t=0;t!==o;++t)i[t]=a[c+t]*l+a[s+t]*e;return i}let d=o*2,f=e-1;for(let p=0;p!==o;++p){let o=a[c+p],m=a[s+p],h=f*d+p*2,g=u[h],_=u[h+1],v=e*d+p*2,y=l[v],b=l[v+1],x=ea(n,t,g,y,r);i[p]=Qi(x,o,_,b,m)}return i}};function Qi(e,t,n,r,i){let a=1-e;return a*a*a*t+3*a*a*e*n+3*a*e*e*r+e*e*e*i}function $i(e,t,n,r,i){let a=1-e;return 3*a*a*(n-t)+6*a*e*(r-n)+3*e*e*(i-r)}function ea(e,t,n,r,i){let a=(e-t)/(i-t);for(let o=0;o<8;o++){let o=Qi(a,t,n,r,i)-e;if(Math.abs(o)<1e-10)break;let s=$i(a,t,n,r,i);if(Math.abs(s)<1e-10)break;a=Math.max(0,Math.min(1,a-o/s))}return a}var ta=class{constructor(e,t,n,r){if(e===void 0)throw Error(`THREE.KeyframeTrack: track name is undefined`);if(t===void 0||t.length===0)throw Error(`THREE.KeyframeTrack: no keyframes in track named `+e);this.name=e,this.times=Gi(t,this.TimeBufferType),this.values=Gi(n,this.ValueBufferType),this.setInterpolation(r||this.DefaultInterpolation)}static toJSON(e){let t=e.constructor,n;if(t.toJSON!==this.toJSON)n=t.toJSON(e);else{n={name:e.name,times:Gi(e.times,Array),values:Gi(e.values,Array)};let t=e.getInterpolation();t!==e.DefaultInterpolation&&(n.interpolation=t),Ki(e.settings)&&(n.settings={inTangents:Gi(e.settings.inTangents,Array),outTangents:Gi(e.settings.outTangents,Array)})}return n.type=e.ValueTypeName,n}InterpolantFactoryMethodDiscrete(e){return new Xi(this.times,this.values,this.getValueSize(),e)}InterpolantFactoryMethodLinear(e){return new Yi(this.times,this.values,this.getValueSize(),e)}InterpolantFactoryMethodSmooth(e){return new Ji(this.times,this.values,this.getValueSize(),e)}InterpolantFactoryMethodBezier(e){let t=new Zi(this.times,this.values,this.getValueSize(),e);return this.settings&&(t.inTangents=this.settings.inTangents,t.outTangents=this.settings.outTangents),t}setInterpolation(e){let t;switch(e){case S:t=this.InterpolantFactoryMethodDiscrete;break;case C:t=this.InterpolantFactoryMethodLinear;break;case w:t=this.InterpolantFactoryMethodSmooth;break;case T:t=this.InterpolantFactoryMethodBezier}if(t===void 0){let t=`unsupported interpolation for `+this.ValueTypeName+` keyframe track named `+this.name;if(this.createInterpolant===void 0){if(e!==this.DefaultInterpolation)this.setInterpolation(this.DefaultInterpolation);else throw Error(t)}return L(`KeyframeTrack:`,t),this}return this.createInterpolant=t,this}getInterpolation(){switch(this.createInterpolant){case this.InterpolantFactoryMethodDiscrete:return S;case this.InterpolantFactoryMethodLinear:return C;case this.InterpolantFactoryMethodSmooth:return w;case this.InterpolantFactoryMethodBezier:return T}}getValueSize(){return this.values.length/this.times.length}shift(e){if(e!==0){let t=this.times;for(let n=0,r=t.length;n!==r;++n)t[n]+=e;Ki(this.settings)&&(na(this.settings.inTangents,e),na(this.settings.outTangents,e))}return this}scale(e){if(e!==1){let t=this.times;for(let n=0,r=t.length;n!==r;++n)t[n]*=e;Ki(this.settings)&&(ra(this.settings.inTangents,e),ra(this.settings.outTangents,e))}return this}trim(e,t){let n=this.times,r=n.length,i=0,a=r-1;for(;i!==r&&n[i]<e;)++i;for(;a!==-1&&n[a]>t;)--a;if(++a,i!==0||a!==r){i>=a&&(a=Math.max(a,1),i=a-1);let e=this.getValueSize();this.times=n.slice(i,a),this.values=this.values.slice(i*e,a*e)}return this}validate(){let e=!0,t=this.getValueSize();t-Math.floor(t)!==0&&(R(`KeyframeTrack: Invalid value size in track.`,this),e=!1);let n=this.times,r=this.values,i=n.length;i===0&&(R(`KeyframeTrack: Track is empty.`,this),e=!1);let a=null;for(let t=0;t!==i;t++){let r=n[t];if(typeof r==`number`&&isNaN(r)){R(`KeyframeTrack: Time is not a valid number.`,this,t,r),e=!1;break}if(a!==null&&a>r){R(`KeyframeTrack: Out of order keys.`,this,t,r,a),e=!1;break}a=r}if(r!==void 0&&F(r))for(let t=0,n=r.length;t!==n;++t){let n=r[t];if(isNaN(n)){R(`KeyframeTrack: Value is not a valid number.`,this,t,n),e=!1;break}}return e}optimize(){let e=this.times.slice(),t=this.values.slice(),n=this.getValueSize(),r=this.getInterpolation()===w,i=e.length-1,a=1;for(let o=1;o<i;++o){let i=!1,s=e[o];if(s!==e[o+1]&&(o!==1||s!==e[0])){if(r)i=!0;else{let e=o*n,r=e-n,a=e+n;for(let o=0;o!==n;++o){let n=t[e+o];if(n!==t[r+o]||n!==t[a+o]){i=!0;break}}}}if(i){if(o!==a){e[a]=e[o];let r=o*n,i=a*n;for(let e=0;e!==n;++e)t[i+e]=t[r+e]}++a}}if(i>0){e[a]=e[i];for(let e=i*n,r=a*n,o=0;o!==n;++o)t[r+o]=t[e+o];++a}return a===e.length?(this.times=e,this.values=t):(this.times=e.slice(0,a),this.values=t.slice(0,a*n)),this}clone(){let e=this.times.slice(),t=this.values.slice(),n=new this.constructor(this.name,e,t);return n.createInterpolant=this.createInterpolant,Ki(this.settings)&&(n.settings={inTangents:this.settings.inTangents.slice(),outTangents:this.settings.outTangents.slice()}),n}};function na(e,t){for(let n=0,r=e.length;n!==r;n+=2)e[n]+=t}function ra(e,t){for(let n=0,r=e.length;n!==r;n+=2)e[n]*=t}ta.prototype.ValueTypeName=``,ta.prototype.TimeBufferType=Float32Array,ta.prototype.ValueBufferType=Float32Array,ta.prototype.DefaultInterpolation=C;var ia=class extends ta{constructor(e,t,n){super(e,t,n)}};ia.prototype.ValueTypeName=`bool`,ia.prototype.ValueBufferType=Array,ia.prototype.DefaultInterpolation=S,ia.prototype.InterpolantFactoryMethodLinear=void 0,ia.prototype.InterpolantFactoryMethodSmooth=void 0;var aa=class extends ta{constructor(e,t,n,r){super(e,t,n,r)}};aa.prototype.ValueTypeName=`color`;var oa=class extends ta{constructor(e,t,n,r){super(e,t,n,r)}};oa.prototype.ValueTypeName=`number`;var sa=class extends qi{constructor(e,t,n,r){super(e,t,n,r)}interpolate_(e,t,n,r){let i=this.resultBuffer,a=this.sampleValues,o=this.valueSize,s=(n-t)/(r-t),c=e*o;for(let e=c+o;c!==e;c+=4)Fe.slerpFlat(i,0,a,c-o,a,c,s);return i}},ca=class extends ta{constructor(e,t,n,r){super(e,t,n,r)}InterpolantFactoryMethodLinear(e){return new sa(this.times,this.values,this.getValueSize(),e)}};ca.prototype.ValueTypeName=`quaternion`,ca.prototype.InterpolantFactoryMethodSmooth=void 0;var la=class extends ta{constructor(e,t,n){super(e,t,n)}};la.prototype.ValueTypeName=`string`,la.prototype.ValueBufferType=Array,la.prototype.DefaultInterpolation=S,la.prototype.InterpolantFactoryMethodLinear=void 0,la.prototype.InterpolantFactoryMethodSmooth=void 0;var ua=class extends ta{constructor(e,t,n,r){super(e,t,n,r)}};ua.prototype.ValueTypeName=`vector`;var da={enabled:!1,files:{},add:function(e,t){this.enabled!==!1&&(fa(e)||(this.files[e]=t))},get:function(e){if(this.enabled!==!1&&!fa(e))return this.files[e]},remove:function(e){delete this.files[e]},clear:function(){this.files={}}};function fa(e){try{let t=e.slice(e.indexOf(`:`)+1);return new URL(t).protocol===`blob:`}catch{return!1}}var pa=new class{constructor(e,t,n){let r=this,i=!1,a=0,o=0,s,c=[];this.onStart=void 0,this.onLoad=e,this.onProgress=t,this.onError=n,this._abortController=null,this.itemStart=function(e){o++,i===!1&&r.onStart!==void 0&&r.onStart(e,a,o),i=!0},this.itemEnd=function(e){a++,r.onProgress!==void 0&&r.onProgress(e,a,o),a===o&&(i=!1,r.onLoad!==void 0&&r.onLoad())},this.itemError=function(e){r.onError!==void 0&&r.onError(e)},this.resolveURL=function(e){return e=e.normalize(`NFC`),s?s(e):e},this.setURLModifier=function(e){return s=e,this},this.addHandler=function(e,t){return c.push(e,t),this},this.removeHandler=function(e){let t=c.indexOf(e);return t!==-1&&c.splice(t,2),this},this.getHandler=function(e){for(let t=0,n=c.length;t<n;t+=2){let n=c[t],r=c[t+1];if(n.global&&(n.lastIndex=0),n.test(e))return r}return null},this.abort=function(){return this.abortController.abort(),this._abortController=null,this}}get abortController(){return this._abortController||=new AbortController,this._abortController}},ma=class{constructor(e){this.manager=e===void 0?pa:e,this.crossOrigin=`anonymous`,this.withCredentials=!1,this.path=``,this.resourcePath=``,this.requestHeader={},this.priority=`auto`,this.cache=`default`,typeof __THREE_DEVTOOLS__<`u`&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent(`observe`,{detail:this}))}load(){}loadAsync(e,t){let n=this;return new Promise(function(r,i){n.load(e,r,t,i)})}parse(){}setCrossOrigin(e){return this.crossOrigin=e,this}setWithCredentials(e){return this.withCredentials=e,this}setPath(e){return this.path=e,this}setResourcePath(e){return this.resourcePath=e,this}setRequestHeader(e){return this.requestHeader=e,this}setPriority(e){return this.priority=e,this}setCache(e){return this.cache=e,this}abort(){return this}};ma.DEFAULT_MATERIAL_NAME=`__DEFAULT`;var ha=new WeakMap,ga=class extends ma{constructor(e){super(e)}load(e,t,n,r){this.path!==void 0&&(e=this.path+e),e=this.manager.resolveURL(e);let i=this,a=da.get(`image:${e}`);if(a!==void 0){if(a.complete===!0)i.manager.itemStart(e),setTimeout(function(){t&&t(a),i.manager.itemEnd(e)},0);else{let e=ha.get(a);e===void 0&&(e=[],ha.set(a,e)),e.push({onLoad:t,onError:r})}return a}let o=re(`img`);function s(){l(),t&&t(this);let n=ha.get(this)||[];for(let e=0;e<n.length;e++){let t=n[e];t.onLoad&&t.onLoad(this)}ha.delete(this),i.manager.itemEnd(e)}function c(t){l(),r&&r(t),da.remove(`image:${e}`);let n=ha.get(this)||[];for(let e=0;e<n.length;e++){let r=n[e];r.onError&&r.onError(t)}ha.delete(this),i.manager.itemError(e),i.manager.itemEnd(e)}function l(){o.removeEventListener(`load`,s,!1),o.removeEventListener(`error`,c,!1)}return o.addEventListener(`load`,s,!1),o.addEventListener(`error`,c,!1),e.slice(0,5)!==`data:`&&this.crossOrigin!==void 0&&(o.crossOrigin=this.crossOrigin),da.add(`image:${e}`,o),i.manager.itemStart(e),o.fetchPriority=this.priority,o.src=e,o}},_a=class extends ma{constructor(e){super(e)}load(e,t,n,r){let i=new Ze,a=new ga(this.manager);return a.setPriority(this.priority),a.setCache(this.cache),a.setCrossOrigin(this.crossOrigin),a.setPath(this.path),a.load(e,function(e){i.image=e,i.needsUpdate=!0,t!==void 0&&t(i)},n,r),i}},va=class extends At{static registerNode(e){this.prototype._lightNode=e}constructor(e,t=1){super(),this.isLight=!0,this.type=`Light`,this.color=new q(e),this.intensity=t}copy(e,t){return super.copy(e,t),this.color.copy(e.color),this.intensity=e.intensity,this}toJSON(e){let t=super.toJSON(e);return t.object.color=this.color.getHex(),t.object.intensity=this.intensity,t}},ya=class extends va{constructor(e,t,n){super(e,n),this.isHemisphereLight=!0,this.type=`HemisphereLight`,this.position.copy(At.DEFAULT_UP),this.updateMatrix(),this.groundColor=new q(t)}copy(e,t){return super.copy(e,t),this.groundColor.copy(e.groundColor),this}toJSON(e){let t=super.toJSON(e);return t.object.groundColor=this.groundColor.getHex(),t}},ba=new rt,xa=new W,Sa=new W,Ca=class{constructor(e){this.camera=e,this.intensity=1,this.bias=0,this.biasNode=null,this.normalBias=0,this.radius=1,this.blurSamples=8,this.mapSize=new U(512,512),this.mapType=o,this.map=null,this.mapPass=null,this.matrix=new rt,this.autoUpdate=!0,this.needsUpdate=!1,this._frustum=new Rr,this._frameExtents=new U(1,1),this._viewportCount=1,this._viewports=[new Qe(0,0,1,1)]}getViewportCount(){return this._viewportCount}getCamera(){return this.camera}getFrustum(){return this._frustum}updateMatrices(e){let t=this.camera;xa.setFromMatrixPosition(e.matrixWorld),t.position.copy(xa),Sa.setFromMatrixPosition(e.target.matrixWorld),t.lookAt(Sa),t.updateMatrixWorld(),this._updateMatrix(t,this.matrix,this._frustum)}_updateMatrix(e,t,n,r){ba.multiplyMatrices(e.projectionMatrix,e.matrixWorldInverse),n.setFromProjectionMatrix(ba,e.coordinateSystem,e.reversedDepth);let i=this._frameExtents,a=r?r.z/i.x:1,o=r?r.w/i.y:1,s=r?r.x/i.x:0,c=r?r.y/i.y:0;e.coordinateSystem===2001||e.reversedDepth?t.set(.5*a,0,0,.5*a+s,0,.5*o,0,.5*o+c,0,0,1,0,0,0,0,1):t.set(.5*a,0,0,.5*a+s,0,.5*o,0,.5*o+c,0,0,.5,.5,0,0,0,1),t.multiply(ba)}getViewport(e){return this._viewports[e]}getFrameExtents(){return this._frameExtents}dispose(){this.map&&this.map.dispose(),this.mapPass&&this.mapPass.dispose()}copy(e){return this.camera=e.camera.clone(),this.intensity=e.intensity,this.bias=e.bias,this.radius=e.radius,this.autoUpdate=e.autoUpdate,this.needsUpdate=e.needsUpdate,this.normalBias=e.normalBias,this.blurSamples=e.blurSamples,this.mapSize.copy(e.mapSize),this.mapType=e.mapType,this.biasNode=e.biasNode,this}clone(){return new this.constructor().copy(this)}toJSON(){let e={};return e.intensity=this.intensity,e.bias=this.bias,e.normalBias=this.normalBias,e.radius=this.radius,e.blurSamples=this.blurSamples,e.mapSize=this.mapSize.toArray(),e.mapType=this.mapType,e.camera=this.camera.toJSON(!1).object,delete e.camera.matrix,e}},wa=new W,Ta=new Fe,Ea=new W,Da=class extends At{constructor(){super(),this.isCamera=!0,this.type=`Camera`,this.matrixWorldInverse=new rt,this.projectionMatrix=new rt,this.projectionMatrixInverse=new rt,this.coordinateSystem=te,this._reversedDepth=!1}get reversedDepth(){return this._reversedDepth}copy(e,t){return super.copy(e,t),this.matrixWorldInverse.copy(e.matrixWorldInverse),this.projectionMatrix.copy(e.projectionMatrix),this.projectionMatrixInverse.copy(e.projectionMatrixInverse),this.coordinateSystem=e.coordinateSystem,this}getWorldDirection(e){return super.getWorldDirection(e).negate()}updateMatrixWorld(e){super.updateMatrixWorld(e),this.matrixWorld.decompose(wa,Ta,Ea),Ea.x===1&&Ea.y===1&&Ea.z===1?this.matrixWorldInverse.copy(this.matrixWorld).invert():this.matrixWorldInverse.compose(wa,Ta,Ea.set(1,1,1)).invert()}updateWorldMatrix(e,t,n=!1){super.updateWorldMatrix(e,t,n),this.matrixWorld.decompose(wa,Ta,Ea),Ea.x===1&&Ea.y===1&&Ea.z===1?this.matrixWorldInverse.copy(this.matrixWorld).invert():this.matrixWorldInverse.compose(wa,Ta,Ea.set(1,1,1)).invert()}clone(){return new this.constructor().copy(this)}},Oa=new W,ka=new U,Aa=new U,ja=class extends Da{constructor(e=50,t=1,n=.1,r=2e3){super(),this.isPerspectiveCamera=!0,this.type=`PerspectiveCamera`,this.fov=e,this.zoom=1,this.near=n,this.far=r,this.focus=10,this.aspect=t,this.view=null,this.filmGauge=35,this.filmOffset=0,this.updateProjectionMatrix()}copy(e,t){return super.copy(e,t),this.fov=e.fov,this.zoom=e.zoom,this.near=e.near,this.far=e.far,this.focus=e.focus,this.aspect=e.aspect,this.view=e.view===null?null:Object.assign({},e.view),this.filmGauge=e.filmGauge,this.filmOffset=e.filmOffset,this}setFocalLength(e){let t=.5*this.getFilmHeight()/e;this.fov=fe*2*Math.atan(t),this.updateProjectionMatrix()}getFocalLength(){let e=Math.tan(de*.5*this.fov);return .5*this.getFilmHeight()/e}getEffectiveFOV(){return fe*2*Math.atan(Math.tan(de*.5*this.fov)/this.zoom)}getFilmWidth(){return this.filmGauge*Math.min(this.aspect,1)}getFilmHeight(){return this.filmGauge/Math.max(this.aspect,1)}getViewBounds(e,t,n){Oa.set(-1,-1,.5).applyMatrix4(this.projectionMatrixInverse),t.set(Oa.x,Oa.y).multiplyScalar(-e/Oa.z),Oa.set(1,1,.5).applyMatrix4(this.projectionMatrixInverse),n.set(Oa.x,Oa.y).multiplyScalar(-e/Oa.z)}getViewSize(e,t){return this.getViewBounds(e,ka,Aa),t.subVectors(Aa,ka)}setViewOffset(e,t,n,r,i,a){this.aspect=e/t,this.view===null&&(this.view={enabled:!0,fullWidth:1,fullHeight:1,offsetX:0,offsetY:0,width:1,height:1}),this.view.enabled=!0,this.view.fullWidth=e,this.view.fullHeight=t,this.view.offsetX=n,this.view.offsetY=r,this.view.width=i,this.view.height=a,this.updateProjectionMatrix()}clearViewOffset(){this.view!==null&&(this.view.enabled=!1),this.updateProjectionMatrix()}updateProjectionMatrix(){let e=this.near,t=e*Math.tan(de*.5*this.fov)/this.zoom,n=2*t,r=this.aspect*n,i=-.5*r,a=this.view;if(this.view!==null&&this.view.enabled){let e=a.fullWidth,o=a.fullHeight;i+=a.offsetX*r/e,t-=a.offsetY*n/o,r*=a.width/e,n*=a.height/o}let o=this.filmOffset;o!==0&&(i+=e*o/this.getFilmWidth()),this.projectionMatrix.makePerspective(i,i+r,t,t-n,e,this.far,this.coordinateSystem,this.reversedDepth),this.projectionMatrixInverse.copy(this.projectionMatrix).invert()}toJSON(e){let t=super.toJSON(e);return t.object.fov=this.fov,t.object.zoom=this.zoom,t.object.near=this.near,t.object.far=this.far,t.object.focus=this.focus,t.object.aspect=this.aspect,this.view!==null&&(t.object.view=Object.assign({},this.view)),t.object.filmGauge=this.filmGauge,t.object.filmOffset=this.filmOffset,t}},Ma=class extends Ca{constructor(){super(new ja(90,1,.5,500)),this.isPointLightShadow=!0}},Na=class extends va{constructor(e,t,n=0,r=2){super(e,t),this.isPointLight=!0,this.type=`PointLight`,this.distance=n,this.decay=r,this.shadow=new Ma}get power(){return this.intensity*4*Math.PI}set power(e){this.intensity=e/(4*Math.PI)}dispose(){super.dispose(),this.shadow.dispose()}copy(e,t){return super.copy(e,t),this.distance=e.distance,this.decay=e.decay,this.shadow=e.shadow.clone(),this}toJSON(e){let t=super.toJSON(e);return t.object.distance=this.distance,t.object.decay=this.decay,t.object.shadow=this.shadow.toJSON(),t}},Pa=class extends Da{constructor(e=-1,t=1,n=1,r=-1,i=.1,a=2e3){super(),this.isOrthographicCamera=!0,this.type=`OrthographicCamera`,this.zoom=1,this.view=null,this.left=e,this.right=t,this.top=n,this.bottom=r,this.near=i,this.far=a,this.updateProjectionMatrix()}copy(e,t){return super.copy(e,t),this.left=e.left,this.right=e.right,this.top=e.top,this.bottom=e.bottom,this.near=e.near,this.far=e.far,this.zoom=e.zoom,this.view=e.view===null?null:Object.assign({},e.view),this}setViewOffset(e,t,n,r,i,a){this.view===null&&(this.view={enabled:!0,fullWidth:1,fullHeight:1,offsetX:0,offsetY:0,width:1,height:1}),this.view.enabled=!0,this.view.fullWidth=e,this.view.fullHeight=t,this.view.offsetX=n,this.view.offsetY=r,this.view.width=i,this.view.height=a,this.updateProjectionMatrix()}clearViewOffset(){this.view!==null&&(this.view.enabled=!1),this.updateProjectionMatrix()}updateProjectionMatrix(){let e=(this.right-this.left)/(2*this.zoom),t=(this.top-this.bottom)/(2*this.zoom),n=(this.right+this.left)/2,r=(this.top+this.bottom)/2,i=n-e,a=n+e,o=r+t,s=r-t;if(this.view!==null&&this.view.enabled){let e=(this.right-this.left)/this.view.fullWidth/this.zoom,t=(this.top-this.bottom)/this.view.fullHeight/this.zoom;i+=e*this.view.offsetX,a=i+e*this.view.width,o-=t*this.view.offsetY,s=o-t*this.view.height}this.projectionMatrix.makeOrthographic(i,a,o,s,this.near,this.far,this.coordinateSystem,this.reversedDepth),this.projectionMatrixInverse.copy(this.projectionMatrix).invert()}toJSON(e){let t=super.toJSON(e);return t.object.zoom=this.zoom,t.object.left=this.left,t.object.right=this.right,t.object.top=this.top,t.object.bottom=this.bottom,t.object.near=this.near,t.object.far=this.far,this.view!==null&&(t.object.view=Object.assign({},this.view)),t}},Fa=class extends Ca{constructor(){super(new Pa(-5,5,5,-5,.5,500)),this.isDirectionalLightShadow=!0}},Ia=class extends va{constructor(e,t){super(e,t),this.isDirectionalLight=!0,this.type=`DirectionalLight`,this.position.copy(At.DEFAULT_UP),this.updateMatrix(),this.target=new At,this.shadow=new Fa}dispose(){super.dispose(),this.shadow.dispose()}copy(e){return super.copy(e),this.target=e.target.clone(),this.shadow=e.shadow.clone(),this}toJSON(e){let t=super.toJSON(e);return t.object.shadow=this.shadow.toJSON(),t.object.target=this.target.uuid,t}},La=class extends Pn{constructor(){super(),this.isInstancedBufferGeometry=!0,this.type=`InstancedBufferGeometry`,this.instanceCount=1/0}copy(e){return super.copy(e),this.instanceCount=e.instanceCount,this}toJSON(){let e=super.toJSON();return e.instanceCount=this.instanceCount,e.isInstancedBufferGeometry=!0,e}},Ra=-90,za=1,Ba=class extends At{constructor(e,t,n){super(),this.type=`CubeCamera`,this.renderTarget=n,this.coordinateSystem=null,this.activeMipmapLevel=0;let r=new ja(Ra,za,e,t);r.layers=this.layers,this.add(r);let i=new ja(Ra,za,e,t);i.layers=this.layers,this.add(i);let a=new ja(Ra,za,e,t);a.layers=this.layers,this.add(a);let o=new ja(Ra,za,e,t);o.layers=this.layers,this.add(o);let s=new ja(Ra,za,e,t);s.layers=this.layers,this.add(s);let c=new ja(Ra,za,e,t);c.layers=this.layers,this.add(c)}updateCoordinateSystem(){let e=this.coordinateSystem,t=this.children.concat(),[n,r,i,a,o,s]=t;for(let e of t)this.remove(e);if(e===2e3)n.up.set(0,1,0),n.lookAt(1,0,0),r.up.set(0,1,0),r.lookAt(-1,0,0),i.up.set(0,0,-1),i.lookAt(0,1,0),a.up.set(0,0,1),a.lookAt(0,-1,0),o.up.set(0,1,0),o.lookAt(0,0,1),s.up.set(0,1,0),s.lookAt(0,0,-1);else if(e===2001)n.up.set(0,-1,0),n.lookAt(-1,0,0),r.up.set(0,-1,0),r.lookAt(1,0,0),i.up.set(0,0,1),i.lookAt(0,1,0),a.up.set(0,0,-1),a.lookAt(0,-1,0),o.up.set(0,-1,0),o.lookAt(0,0,1),s.up.set(0,-1,0),s.lookAt(0,0,-1);else throw Error(`THREE.CubeCamera.updateCoordinateSystem(): Invalid coordinate system: `+e);for(let e of t)this.add(e),e.updateMatrixWorld()}update(e,t){this.parent===null&&this.updateMatrixWorld();let{renderTarget:n,activeMipmapLevel:r}=this;this.coordinateSystem!==e.coordinateSystem&&(this.coordinateSystem=e.coordinateSystem,this.updateCoordinateSystem());let[i,a,o,s,c,l]=this.children,u=e.getRenderTarget(),d=e.getActiveCubeFace(),f=e.getActiveMipmapLevel(),p=e.xr.enabled;e.xr.enabled=!1;let m=n.texture.mipmapsAutoUpdate;n.texture.mipmapsAutoUpdate=!1;let h=!1;h=e.isWebGLRenderer===!0?e.state.buffers.depth.getReversed():e.reversedDepthBuffer,e.setRenderTarget(n,0,r),h&&e.autoClear===!1&&e.clearDepth(),e.render(t,i),e.setRenderTarget(n,1,r),h&&e.autoClear===!1&&e.clearDepth(),e.render(t,a),e.setRenderTarget(n,2,r),h&&e.autoClear===!1&&e.clearDepth(),e.render(t,o),e.setRenderTarget(n,3,r),h&&e.autoClear===!1&&e.clearDepth(),e.render(t,s),e.setRenderTarget(n,4,r),h&&e.autoClear===!1&&e.clearDepth(),e.render(t,c),n.texture.mipmapsAutoUpdate=m,e.setRenderTarget(n,5,r),h&&e.autoClear===!1&&e.clearDepth(),e.render(t,l),e.setRenderTarget(u,d,f),e.xr.enabled=p,n.texture.needsPMREMUpdate=!0}},Va=class extends ja{constructor(e=[]){super(),this.isArrayCamera=!0,this.isMultiViewCamera=!1,this.cameras=e,this.perCameraFrustumCulled=!1}},Ha=class{constructor(){this._previousTime=0,this._currentTime=0,this._startTime=performance.now(),this._delta=0,this._elapsed=0,this._timescale=1,this._document=null,this._pageVisibilityHandler=null}connect(e){this._document=e,e.hidden!==void 0&&(this._pageVisibilityHandler=Ua.bind(this),e.addEventListener(`visibilitychange`,this._pageVisibilityHandler,!1))}disconnect(){this._pageVisibilityHandler!==null&&(this._document.removeEventListener(`visibilitychange`,this._pageVisibilityHandler),this._pageVisibilityHandler=null),this._document=null}getDelta(){return this._delta/1e3}getElapsed(){return this._elapsed/1e3}getTimescale(){return this._timescale}setTimescale(e){return this._timescale=e,this}reset(){return this._currentTime=performance.now()-this._startTime,this}dispose(){this.disconnect()}update(e){return this._pageVisibilityHandler!==null&&this._document.hidden===!0?this._delta=0:(this._previousTime=this._currentTime,this._currentTime=(e===void 0?performance.now():e)-this._startTime,this._delta=(this._currentTime-this._previousTime)*this._timescale,this._elapsed+=this._delta),this}};function Ua(){this._document.hidden===!1&&this.reset()}var Wa=`\\[\\]\\.:\\/`,Ga=RegExp(`[\\[\\]\\.:\\/]`,`g`),Ka=`[^\\[\\]\\.:\\/]`,qa=`[^`+Wa.replace(`\\.`,``)+`]`,Ja=`((?:WC+[\\/:])*)`.replace(`WC`,Ka),Ya=`(WCOD+)?`.replace(`WCOD`,qa),Xa=`(?:\\.(WC+)(?:\\[(.+)\\])?)?`.replace(`WC`,Ka),Za=`\\.(WC+)(?:\\[(.+)\\])?`.replace(`WC`,Ka),Qa=RegExp(`^`+Ja+Ya+Xa+Za+`$`),$a=[`material`,`materials`,`bones`,`map`],eo=class{constructor(e,t,n){let r=n||to.parseTrackName(t);this._targetGroup=e,this._bindings=e.subscribe_(t,r)}getValue(e,t){this.bind();let n=this._targetGroup.nCachedObjects_,r=this._bindings[n];r!==void 0&&r.getValue(e,t)}setValue(e,t){let n=this._bindings;for(let r=this._targetGroup.nCachedObjects_,i=n.length;r!==i;++r)n[r].setValue(e,t)}bind(){let e=this._bindings;for(let t=this._targetGroup.nCachedObjects_,n=e.length;t!==n;++t)e[t].bind()}unbind(){let e=this._bindings;for(let t=this._targetGroup.nCachedObjects_,n=e.length;t!==n;++t)e[t].unbind()}},to=class e{constructor(t,n,r){this.path=n,this.parsedPath=r||e.parseTrackName(n),this.node=e.findNode(t,this.parsedPath.nodeName),this.rootNode=t,this.getValue=this._getValue_unbound,this.setValue=this._setValue_unbound}static create(t,n,r){return t&&t.isAnimationObjectGroup?new e.Composite(t,n,r):new e(t,n,r)}static sanitizeNodeName(e){return e.replace(/\s/g,`_`).replace(Ga,``)}static parseTrackName(e){let t=Qa.exec(e);if(t===null)throw Error(`THREE.PropertyBinding: Cannot parse trackName: `+e);let n={nodeName:t[2],objectName:t[3],objectIndex:t[4],propertyName:t[5],propertyIndex:t[6]},r=n.nodeName&&n.nodeName.lastIndexOf(`.`);if(r!==void 0&&r!==-1){let e=n.nodeName.substring(r+1);$a.indexOf(e)!==-1&&(n.nodeName=n.nodeName.substring(0,r),n.objectName=e)}if(n.propertyName===null||n.propertyName.length===0)throw Error(`THREE.PropertyBinding: can not parse propertyName from trackName: `+e);return n}static findNode(e,t){if(t===void 0||t===``||t===`.`||t===-1||t===e.name||t===e.uuid)return e;if(e.skeleton){let n=e.skeleton.getBoneByName(t);if(n!==void 0)return n}if(e.children){let n=function(e){for(let r=0;r<e.length;r++){let i=e[r];if(i.name===t||i.uuid===t)return i;let a=n(i.children);if(a)return a}return null},r=n(e.children);if(r)return r}return null}_getValue_unavailable(){}_setValue_unavailable(){}_getValue_direct(e,t){e[t]=this.targetObject[this.propertyName]}_getValue_array(e,t){let n=this.resolvedProperty;for(let r=0,i=n.length;r!==i;++r)e[t++]=n[r]}_getValue_arrayElement(e,t){e[t]=this.resolvedProperty[this.propertyIndex]}_getValue_toArray(e,t){this.resolvedProperty.toArray(e,t)}_setValue_direct(e,t){this.targetObject[this.propertyName]=e[t]}_setValue_direct_setNeedsUpdate(e,t){this.targetObject[this.propertyName]=e[t],this.targetObject.needsUpdate=!0}_setValue_direct_setMatrixWorldNeedsUpdate(e,t){this.targetObject[this.propertyName]=e[t],this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_array(e,t){let n=this.resolvedProperty;for(let r=0,i=n.length;r!==i;++r)n[r]=e[t++]}_setValue_array_setNeedsUpdate(e,t){let n=this.resolvedProperty;for(let r=0,i=n.length;r!==i;++r)n[r]=e[t++];this.targetObject.needsUpdate=!0}_setValue_array_setMatrixWorldNeedsUpdate(e,t){let n=this.resolvedProperty;for(let r=0,i=n.length;r!==i;++r)n[r]=e[t++];this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_arrayElement(e,t){this.resolvedProperty[this.propertyIndex]=e[t]}_setValue_arrayElement_setNeedsUpdate(e,t){this.resolvedProperty[this.propertyIndex]=e[t],this.targetObject.needsUpdate=!0}_setValue_arrayElement_setMatrixWorldNeedsUpdate(e,t){this.resolvedProperty[this.propertyIndex]=e[t],this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_fromArray(e,t){this.resolvedProperty.fromArray(e,t)}_setValue_fromArray_setNeedsUpdate(e,t){this.resolvedProperty.fromArray(e,t),this.targetObject.needsUpdate=!0}_setValue_fromArray_setMatrixWorldNeedsUpdate(e,t){this.resolvedProperty.fromArray(e,t),this.targetObject.matrixWorldNeedsUpdate=!0}_getValue_unbound(e,t){this.bind(),this.getValue(e,t)}_setValue_unbound(e,t){this.bind(),this.setValue(e,t)}bind(){let t=this.node,n=this.parsedPath,r=n.objectName,i=n.propertyName,a=n.propertyIndex;if(t||(t=e.findNode(this.rootNode,n.nodeName),this.node=t),this.getValue=this._getValue_unavailable,this.setValue=this._setValue_unavailable,!t){L(`PropertyBinding: No target node found for track: `+this.path+`.`);return}if(r){let e=n.objectIndex;switch(r){case`materials`:if(!t.material){R(`PropertyBinding: Can not bind to material as node does not have a material.`,this);return}if(!t.material.materials){R(`PropertyBinding: Can not bind to material.materials as node.material does not have a materials array.`,this);return}t=t.material.materials;break;case`bones`:if(!t.skeleton){R(`PropertyBinding: Can not bind to bones as node does not have a skeleton.`,this);return}t=t.skeleton.bones;for(let n=0;n<t.length;n++)if(t[n].name===e){e=n;break}break;case`map`:if(`map`in t){t=t.map;break}if(!t.material){R(`PropertyBinding: Can not bind to material as node does not have a material.`,this);return}if(!t.material.map){R(`PropertyBinding: Can not bind to material.map as node.material does not have a map.`,this);return}t=t.material.map;break;default:if(t[r]===void 0){R(`PropertyBinding: Can not bind to objectName of node undefined.`,this);return}t=t[r]}if(e!==void 0){if(t[e]===void 0){R(`PropertyBinding: Trying to bind to objectIndex of objectName, but is undefined.`,this,t);return}t=t[e]}}let o=t[i];if(o===void 0){R(`PropertyBinding: Trying to update property for track: `+n.nodeName+`.`+i+` but it wasn't found.`,t);return}let s=this.Versioning.None;this.targetObject=t,t.isMaterial===!0?s=this.Versioning.NeedsUpdate:t.isObject3D===!0&&(s=this.Versioning.MatrixWorldNeedsUpdate);let c=this.BindingType.Direct;if(a!==void 0){if(i===`morphTargetInfluences`){if(!t.geometry){R(`PropertyBinding: Can not bind to morphTargetInfluences because node does not have a geometry.`,this);return}if(!t.geometry.morphAttributes){R(`PropertyBinding: Can not bind to morphTargetInfluences because node does not have a geometry.morphAttributes.`,this);return}t.morphTargetDictionary[a]!==void 0&&(a=t.morphTargetDictionary[a])}c=this.BindingType.ArrayElement,this.resolvedProperty=o,this.propertyIndex=a}else o.fromArray!==void 0&&o.toArray!==void 0?(c=this.BindingType.HasFromToArray,this.resolvedProperty=o):Array.isArray(o)?(c=this.BindingType.EntireArray,this.resolvedProperty=o):this.propertyName=i;this.getValue=this.GetterByBindingType[c],this.setValue=this.SetterByBindingTypeAndVersioning[c][s]}unbind(){this.node=null,this.getValue=this._getValue_unbound,this.setValue=this._setValue_unbound}};to.Composite=eo,to.prototype.BindingType={Direct:0,EntireArray:1,ArrayElement:2,HasFromToArray:3},to.prototype.Versioning={None:0,NeedsUpdate:1,MatrixWorldNeedsUpdate:2},to.prototype.GetterByBindingType=[to.prototype._getValue_direct,to.prototype._getValue_array,to.prototype._getValue_arrayElement,to.prototype._getValue_toArray],to.prototype.SetterByBindingTypeAndVersioning=[[to.prototype._setValue_direct,to.prototype._setValue_direct_setNeedsUpdate,to.prototype._setValue_direct_setMatrixWorldNeedsUpdate],[to.prototype._setValue_array,to.prototype._setValue_array_setNeedsUpdate,to.prototype._setValue_array_setMatrixWorldNeedsUpdate],[to.prototype._setValue_arrayElement,to.prototype._setValue_arrayElement_setNeedsUpdate,to.prototype._setValue_arrayElement_setMatrixWorldNeedsUpdate],[to.prototype._setValue_fromArray,to.prototype._setValue_fromArray_setNeedsUpdate,to.prototype._setValue_fromArray_setMatrixWorldNeedsUpdate]];var no=new rt,ro=class{constructor(e,t,n=0,r=1/0){this.ray=new dr(e,t),this.near=n,this.far=r,this.camera=null,this.layers=new mt,this.params={Mesh:{},Line:{threshold:1},LOD:{},Points:{threshold:1},Sprite:{}}}set(e,t){this.ray.set(e,t)}setFromCamera(e,t){t.isPerspectiveCamera?(this.ray.origin.setFromMatrixPosition(t.matrixWorld),this.ray.direction.set(e.x,e.y,.5).unproject(t).sub(this.ray.origin).normalize(),this.camera=t):t.isOrthographicCamera?(this.ray.origin.set(e.x,e.y,t.projectionMatrix.elements[14]).unproject(t),this.ray.direction.set(0,0,-1).transformDirection(t.matrixWorld),this.camera=t):R(`Raycaster: Unsupported camera type: `+t.type)}setFromXRController(e){return no.identity().extractRotation(e.matrixWorld),this.ray.origin.setFromMatrixPosition(e.matrixWorld),this.ray.direction.set(0,0,-1).applyMatrix4(no),this}intersectObject(e,t=!0,n=[]){return ao(e,this,n,t),n.sort(io),n}intersectObjects(e,t=!0,n=[]){for(let r=0,i=e.length;r<i;r++)ao(e[r],this,n,t);return n.sort(io),n}};function io(e,t){return e.distance-t.distance}function ao(e,t,n,r){let i=!0;if(e.layers.test(t.layers)&&e.raycast(t,n)===!1&&(i=!1),i===!0&&r===!0){let r=e.children;for(let e=0,i=r.length;e<i;e++)ao(r[e],t,n,!0)}}(class{static{this.prototype.isMatrix2=!0}constructor(e,t,n,r){this.elements=[1,0,0,1],e!==void 0&&this.set(e,t,n,r)}identity(){return this.set(1,0,0,1),this}fromArray(e,t=0){for(let n=0;n<4;n++)this.elements[n]=e[n+t];return this}set(e,t,n,r){let i=this.elements;return i[0]=e,i[2]=t,i[1]=n,i[3]=r,this}});function oo(e,t,n,r){let i=so(r);switch(n){case 1021:return e*t;case _:case v:return e*t/i.components*i.byteLength;case y:case b:return e*t*2/i.components*i.byteLength;case 1022:return e*t*3/i.components*i.byteLength;case m:case x:return e*t*4/i.components*i.byteLength;case 33776:case 33777:return Math.floor((e+3)/4)*Math.floor((t+3)/4)*8;case 33778:case 33779:return Math.floor((e+3)/4)*Math.floor((t+3)/4)*16;case 35841:case 35843:return Math.max(e,16)*Math.max(t,8)/4;case 35840:case 35842:return Math.max(e,8)*Math.max(t,8)/2;case 36196:case 37492:case 37488:case 37489:return Math.floor((e+3)/4)*Math.floor((t+3)/4)*8;case 37496:case 37490:case 37491:case 37808:return Math.floor((e+3)/4)*Math.floor((t+3)/4)*16;case 37809:return Math.floor((e+4)/5)*Math.floor((t+3)/4)*16;case 37810:return Math.floor((e+4)/5)*Math.floor((t+4)/5)*16;case 37811:return Math.floor((e+5)/6)*Math.floor((t+4)/5)*16;case 37812:return Math.floor((e+5)/6)*Math.floor((t+5)/6)*16;case 37813:return Math.floor((e+7)/8)*Math.floor((t+4)/5)*16;case 37814:return Math.floor((e+7)/8)*Math.floor((t+5)/6)*16;case 37815:return Math.floor((e+7)/8)*Math.floor((t+7)/8)*16;case 37816:return Math.floor((e+9)/10)*Math.floor((t+4)/5)*16;case 37817:return Math.floor((e+9)/10)*Math.floor((t+5)/6)*16;case 37818:return Math.floor((e+9)/10)*Math.floor((t+7)/8)*16;case 37819:return Math.floor((e+9)/10)*Math.floor((t+9)/10)*16;case 37820:return Math.floor((e+11)/12)*Math.floor((t+9)/10)*16;case 37821:return Math.floor((e+11)/12)*Math.floor((t+11)/12)*16;case 36492:case 36494:case 36495:return Math.ceil(e/4)*Math.ceil(t/4)*16;case 36283:case 36284:return Math.ceil(e/4)*Math.ceil(t/4)*8;case 36285:case 36286:return Math.ceil(e/4)*Math.ceil(t/4)*16}throw Error(`Unable to determine texture byte length for ${n} format.`)}function so(e){switch(e){case o:case 1010:return{byteLength:1,components:1};case s:case 1011:case u:return{byteLength:2,components:1};case d:case f:return{byteLength:2,components:4};case c:case 1013:case l:return{byteLength:4,components:1};case 35902:case 35899:return{byteLength:4,components:3}}throw Error(`THREE.TextureUtils: Unknown texture type ${e}.`)}typeof __THREE_DEVTOOLS__<`u`&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent(`register`,{detail:{revision:`187`}})),typeof window<`u`&&(window.__THREE__?L(`WARNING: Multiple instances of Three.js being imported.`):window.__THREE__=`187`);
/**
* @license
* Copyright 2010-2026 Three.js Authors
* SPDX-License-Identifier: MIT
*/
function co(){let e=null,t=!1,n=null,r=null;function i(t,a){r=e.requestAnimationFrame(i),n(t,a)}return{start:function(){t!==!0&&n!==null&&e!==null&&(r=e.requestAnimationFrame(i),t=!0)},stop:function(){e!==null&&e.cancelAnimationFrame(r),t=!1},setAnimationLoop:function(e){n=e},setContext:function(t){e=t}}}function lo(e){let t=new WeakMap;function n(t,n){let r=t.array,i=t.usage,a=r.byteLength,o=e.createBuffer();e.bindBuffer(n,o),e.bufferData(n,r,i),t.onUploadCallback();let s;if(r instanceof Float32Array)s=e.FLOAT;else if(typeof Float16Array<`u`&&r instanceof Float16Array)s=e.HALF_FLOAT;else if(r instanceof Uint16Array)s=t.isFloat16BufferAttribute?e.HALF_FLOAT:e.UNSIGNED_SHORT;else if(r instanceof Int16Array)s=e.SHORT;else if(r instanceof Uint32Array)s=e.UNSIGNED_INT;else if(r instanceof Int32Array)s=e.INT;else if(r instanceof Int8Array)s=e.BYTE;else if(r instanceof Uint8Array)s=e.UNSIGNED_BYTE;else if(r instanceof Uint8ClampedArray)s=e.UNSIGNED_BYTE;else throw Error(`THREE.WebGLAttributes: Unsupported buffer data format: `+r);return{buffer:o,type:s,bytesPerElement:r.BYTES_PER_ELEMENT,version:t.version,size:a}}function r(t,n,r){let i=n.array,a=n.updateRanges;if(e.bindBuffer(r,t),a.length===0)e.bufferSubData(r,0,i);else{a.sort((e,t)=>e.start-t.start);let t=0;for(let e=1;e<a.length;e++){let n=a[t],r=a[e];r.start<=n.start+n.count+1?n.count=Math.max(n.count,r.start+r.count-n.start):(++t,a[t]=r)}a.length=t+1;for(let t=0,n=a.length;t<n;t++){let n=a[t];e.bufferSubData(r,n.start*i.BYTES_PER_ELEMENT,i,n.start,n.count)}n.clearUpdateRanges()}n.onUploadCallback()}function i(e){return e.isInterleavedBufferAttribute&&(e=e.data),t.get(e)}function a(n){n.isInterleavedBufferAttribute&&(n=n.data);let r=t.get(n);r&&(e.deleteBuffer(r.buffer),t.delete(n))}function o(e,i){if(e.isInterleavedBufferAttribute&&(e=e.data),e.isGLBufferAttribute){let n=t.get(e);(!n||n.version<e.version)&&t.set(e,{buffer:e.buffer,type:e.type,bytesPerElement:e.elementSize,version:e.version});return}let a=t.get(e);if(a===void 0)t.set(e,n(e,i));else if(a.version<e.version){if(a.size!==e.array.byteLength)throw Error(`THREE.WebGLAttributes: The size of the buffer attribute's array buffer does not match the original size. Resizing buffer attributes is not supported.`);r(a.buffer,e,i),a.version=e.version}}return{get:i,remove:a,update:o}}var uo={alphahash_fragment:`#ifdef USE_ALPHAHASH
	if ( diffuseColor.a < getAlphaHashThreshold( vPosition ) ) discard;
#endif`,alphahash_pars_fragment:`#ifdef USE_ALPHAHASH
	const float ALPHA_HASH_SCALE = 0.05;
	float hash2D( vec2 value ) {
		return fract( 1.0e4 * sin( 17.0 * value.x + 0.1 * value.y ) * ( 0.1 + abs( sin( 13.0 * value.y + value.x ) ) ) );
	}
	float hash3D( vec3 value ) {
		return hash2D( vec2( hash2D( value.xy ), value.z ) );
	}
	float getAlphaHashThreshold( vec3 position ) {
		float maxDeriv = max(
			length( dFdx( position.xyz ) ),
			length( dFdy( position.xyz ) )
		);
		float pixScale = 1.0 / ( ALPHA_HASH_SCALE * maxDeriv );
		vec2 pixScales = vec2(
			exp2( floor( log2( pixScale ) ) ),
			exp2( ceil( log2( pixScale ) ) )
		);
		vec2 alpha = vec2(
			hash3D( floor( pixScales.x * position.xyz ) ),
			hash3D( floor( pixScales.y * position.xyz ) )
		);
		float lerpFactor = fract( log2( pixScale ) );
		float x = ( 1.0 - lerpFactor ) * alpha.x + lerpFactor * alpha.y;
		float a = min( lerpFactor, 1.0 - lerpFactor );
		vec3 cases = vec3(
			x * x / ( 2.0 * a * ( 1.0 - a ) ),
			( x - 0.5 * a ) / ( 1.0 - a ),
			1.0 - ( ( 1.0 - x ) * ( 1.0 - x ) / ( 2.0 * a * ( 1.0 - a ) ) )
		);
		float threshold = ( x < ( 1.0 - a ) )
			? ( ( x < a ) ? cases.x : cases.y )
			: cases.z;
		return clamp( threshold , 1.0e-6, 1.0 );
	}
#endif`,alphamap_fragment:`#ifdef USE_ALPHAMAP
	diffuseColor.a *= texture2D( alphaMap, vAlphaMapUv ).g;
#endif`,alphamap_pars_fragment:`#ifdef USE_ALPHAMAP
	uniform sampler2D alphaMap;
#endif`,alphatest_fragment:`#ifdef USE_ALPHATEST
	#ifdef ALPHA_TO_COVERAGE
	diffuseColor.a = smoothstep( alphaTest, alphaTest + fwidth( diffuseColor.a ), diffuseColor.a );
	if ( diffuseColor.a == 0.0 ) discard;
	#else
	if ( diffuseColor.a < alphaTest ) discard;
	#endif
#endif`,alphatest_pars_fragment:`#ifdef USE_ALPHATEST
	uniform float alphaTest;
#endif`,aomap_fragment:`#ifdef USE_AOMAP
	float ambientOcclusion = ( texture2D( aoMap, vAoMapUv ).r - 1.0 ) * aoMapIntensity + 1.0;
	reflectedLight.indirectDiffuse *= ambientOcclusion;
	#if defined( USE_CLEARCOAT ) 
		clearcoatSpecularIndirect *= ambientOcclusion;
	#endif
	#if defined( USE_SHEEN ) 
		sheenSpecularIndirect *= ambientOcclusion;
	#endif
	#if defined( USE_ENVMAP ) && defined( STANDARD )
		float dotNV = saturate( dot( geometryNormal, geometryViewDir ) );
		reflectedLight.indirectSpecular *= computeSpecularOcclusion( dotNV, ambientOcclusion, material.roughness );
	#endif
#endif`,aomap_pars_fragment:`#ifdef USE_AOMAP
	uniform sampler2D aoMap;
	uniform float aoMapIntensity;
#endif`,batching_pars_vertex:`#ifdef USE_BATCHING
	#if ! defined( GL_ANGLE_multi_draw )
	#define gl_DrawID _gl_DrawID
	uniform int _gl_DrawID;
	#endif
	uniform highp sampler2D batchingTexture;
	uniform highp usampler2D batchingIdTexture;
	mat4 getBatchingMatrix( const in float i ) {
		int size = textureSize( batchingTexture, 0 ).x;
		int j = int( i ) * 4;
		int x = j % size;
		int y = j / size;
		vec4 v1 = texelFetch( batchingTexture, ivec2( x, y ), 0 );
		vec4 v2 = texelFetch( batchingTexture, ivec2( x + 1, y ), 0 );
		vec4 v3 = texelFetch( batchingTexture, ivec2( x + 2, y ), 0 );
		vec4 v4 = texelFetch( batchingTexture, ivec2( x + 3, y ), 0 );
		return mat4( v1, v2, v3, v4 );
	}
	float getIndirectIndex( const in int i ) {
		int size = textureSize( batchingIdTexture, 0 ).x;
		int x = i % size;
		int y = i / size;
		return float( texelFetch( batchingIdTexture, ivec2( x, y ), 0 ).r );
	}
#endif
#ifdef USE_BATCHING_COLOR
	uniform sampler2D batchingColorTexture;
	vec4 getBatchingColor( const in float i ) {
		int size = textureSize( batchingColorTexture, 0 ).x;
		int j = int( i );
		int x = j % size;
		int y = j / size;
		return texelFetch( batchingColorTexture, ivec2( x, y ), 0 );
	}
#endif`,batching_vertex:`#ifdef USE_BATCHING
	mat4 batchingMatrix = getBatchingMatrix( getIndirectIndex( gl_DrawID ) );
#endif`,begin_vertex:`vec3 transformed = vec3( position );
#ifdef USE_ALPHAHASH
	vPosition = vec3( position );
#endif`,beginnormal_vertex:`vec3 objectNormal = vec3( normal );
#ifdef USE_TANGENT
	vec3 objectTangent = vec3( tangent.xyz );
#endif`,bsdfs:`float G_BlinnPhong_Implicit( ) {
	return 0.25;
}
float D_BlinnPhong( const in float shininess, const in float dotNH ) {
	return RECIPROCAL_PI * ( shininess * 0.5 + 1.0 ) * pow( dotNH, shininess );
}
vec3 BRDF_BlinnPhong( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in vec3 specularColor, const in float shininess ) {
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNH = saturate( dot( normal, halfDir ) );
	float dotVH = saturate( dot( viewDir, halfDir ) );
	vec3 F = F_Schlick( specularColor, 1.0, dotVH );
	float G = G_BlinnPhong_Implicit( );
	float D = D_BlinnPhong( shininess, dotNH );
	return F * ( G * D );
} // validated`,iridescence_fragment:`#ifdef USE_IRIDESCENCE
	const mat3 XYZ_TO_REC709 = mat3(
		 3.2404542, -0.9692660,  0.0556434,
		-1.5371385,  1.8760108, -0.2040259,
		-0.4985314,  0.0415560,  1.0572252
	);
	vec3 Fresnel0ToIor( vec3 fresnel0 ) {
		vec3 sqrtF0 = sqrt( fresnel0 );
		return ( vec3( 1.0 ) + sqrtF0 ) / ( vec3( 1.0 ) - sqrtF0 );
	}
	vec3 IorToFresnel0( vec3 transmittedIor, float incidentIor ) {
		return pow2( ( transmittedIor - vec3( incidentIor ) ) / ( transmittedIor + vec3( incidentIor ) ) );
	}
	float IorToFresnel0( float transmittedIor, float incidentIor ) {
		return pow2( ( transmittedIor - incidentIor ) / ( transmittedIor + incidentIor ));
	}
	vec3 evalSensitivity( float OPD, vec3 shift ) {
		float phase = 2.0 * PI * OPD * 1.0e-9;
		vec3 val = vec3( 5.4856e-13, 4.4201e-13, 5.2481e-13 );
		vec3 pos = vec3( 1.6810e+06, 1.7953e+06, 2.2084e+06 );
		vec3 var = vec3( 4.3278e+09, 9.3046e+09, 6.6121e+09 );
		vec3 xyz = val * sqrt( 2.0 * PI * var ) * cos( pos * phase + shift ) * exp( - pow2( phase ) * var );
		xyz.x += 9.7470e-14 * sqrt( 2.0 * PI * 4.5282e+09 ) * cos( 2.2399e+06 * phase + shift[ 0 ] ) * exp( - 4.5282e+09 * pow2( phase ) );
		xyz /= 1.0685e-7;
		vec3 rgb = XYZ_TO_REC709 * xyz;
		return rgb;
	}
	vec3 evalIridescence( float outsideIOR, float eta2, float cosTheta1, float thinFilmThickness, vec3 baseF0 ) {
		vec3 I;
		float iridescenceIOR = mix( outsideIOR, eta2, smoothstep( 0.0, 0.03, thinFilmThickness ) );
		float sinTheta2Sq = pow2( outsideIOR / iridescenceIOR ) * ( 1.0 - pow2( cosTheta1 ) );
		float cosTheta2Sq = 1.0 - sinTheta2Sq;
		if ( cosTheta2Sq < 0.0 ) {
			return vec3( 1.0 );
		}
		float cosTheta2 = sqrt( cosTheta2Sq );
		float R0 = IorToFresnel0( iridescenceIOR, outsideIOR );
		float R12 = F_Schlick( R0, 1.0, cosTheta1 );
		float T121 = 1.0 - R12;
		float phi12 = 0.0;
		if ( iridescenceIOR < outsideIOR ) phi12 = PI;
		float phi21 = PI - phi12;
		vec3 baseIOR = Fresnel0ToIor( clamp( baseF0, 0.0, 0.9999 ) );		vec3 R1 = IorToFresnel0( baseIOR, iridescenceIOR );
		vec3 R23 = F_Schlick( R1, 1.0, cosTheta2 );
		vec3 phi23 = vec3( 0.0 );
		if ( baseIOR[ 0 ] < iridescenceIOR ) phi23[ 0 ] = PI;
		if ( baseIOR[ 1 ] < iridescenceIOR ) phi23[ 1 ] = PI;
		if ( baseIOR[ 2 ] < iridescenceIOR ) phi23[ 2 ] = PI;
		float OPD = 2.0 * iridescenceIOR * thinFilmThickness * cosTheta2;
		vec3 phi = vec3( phi21 ) + phi23;
		vec3 R123 = clamp( R12 * R23, 1e-5, 0.9999 );
		vec3 r123 = sqrt( R123 );
		vec3 Rs = pow2( T121 ) * R23 / ( vec3( 1.0 ) - R123 );
		vec3 C0 = R12 + Rs;
		I = C0;
		vec3 Cm = Rs - T121;
		for ( int m = 1; m <= 2; ++ m ) {
			Cm *= r123;
			vec3 Sm = 2.0 * evalSensitivity( float( m ) * OPD, float( m ) * phi );
			I += Cm * Sm;
		}
		return max( I, vec3( 0.0 ) );
	}
#endif`,bumpmap_pars_fragment:`#ifdef USE_BUMPMAP
	uniform sampler2D bumpMap;
	uniform float bumpScale;
	vec2 dHdxy_fwd() {
		vec2 dSTdx = dFdx( vBumpMapUv );
		vec2 dSTdy = dFdy( vBumpMapUv );
		float Hll = bumpScale * texture2D( bumpMap, vBumpMapUv ).x;
		float dBx = bumpScale * texture2D( bumpMap, vBumpMapUv + dSTdx ).x - Hll;
		float dBy = bumpScale * texture2D( bumpMap, vBumpMapUv + dSTdy ).x - Hll;
		return vec2( dBx, dBy );
	}
	vec3 perturbNormalArb( vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float faceDirection ) {
		vec3 vSigmaX = normalize( dFdx( surf_pos.xyz ) );
		vec3 vSigmaY = normalize( dFdy( surf_pos.xyz ) );
		vec3 vN = surf_norm;
		vec3 R1 = cross( vSigmaY, vN );
		vec3 R2 = cross( vN, vSigmaX );
		float fDet = dot( vSigmaX, R1 ) * faceDirection;
		vec3 vGrad = sign( fDet ) * ( dHdxy.x * R1 + dHdxy.y * R2 );
		return normalize( abs( fDet ) * surf_norm - vGrad );
	}
#endif`,clipping_planes_fragment:`#if NUM_CLIPPING_PLANES > 0
	vec4 plane;
	#ifdef ALPHA_TO_COVERAGE
		float distanceToPlane, distanceGradient;
		float clipOpacity = 1.0;
		#pragma unroll_loop_start
		for ( int i = 0; i < UNION_CLIPPING_PLANES; i ++ ) {
			plane = clippingPlanes[ i ];
			distanceToPlane = - dot( vClipPosition, plane.xyz ) + plane.w;
			distanceGradient = fwidth( distanceToPlane ) / 2.0;
			clipOpacity *= smoothstep( - distanceGradient, distanceGradient, distanceToPlane );
			if ( clipOpacity == 0.0 ) discard;
		}
		#pragma unroll_loop_end
		#if UNION_CLIPPING_PLANES < NUM_CLIPPING_PLANES
			float unionClipOpacity = 1.0;
			#pragma unroll_loop_start
			for ( int i = UNION_CLIPPING_PLANES; i < NUM_CLIPPING_PLANES; i ++ ) {
				plane = clippingPlanes[ i ];
				distanceToPlane = - dot( vClipPosition, plane.xyz ) + plane.w;
				distanceGradient = fwidth( distanceToPlane ) / 2.0;
				unionClipOpacity *= 1.0 - smoothstep( - distanceGradient, distanceGradient, distanceToPlane );
			}
			#pragma unroll_loop_end
			clipOpacity *= 1.0 - unionClipOpacity;
		#endif
		diffuseColor.a *= clipOpacity;
		if ( diffuseColor.a == 0.0 ) discard;
	#else
		#pragma unroll_loop_start
		for ( int i = 0; i < UNION_CLIPPING_PLANES; i ++ ) {
			plane = clippingPlanes[ i ];
			if ( dot( vClipPosition, plane.xyz ) > plane.w ) discard;
		}
		#pragma unroll_loop_end
		#if UNION_CLIPPING_PLANES < NUM_CLIPPING_PLANES
			bool clipped = true;
			#pragma unroll_loop_start
			for ( int i = UNION_CLIPPING_PLANES; i < NUM_CLIPPING_PLANES; i ++ ) {
				plane = clippingPlanes[ i ];
				clipped = ( dot( vClipPosition, plane.xyz ) > plane.w ) && clipped;
			}
			#pragma unroll_loop_end
			if ( clipped ) discard;
		#endif
	#endif
#endif`,clipping_planes_pars_fragment:`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
	uniform vec4 clippingPlanes[ NUM_CLIPPING_PLANES ];
#endif`,clipping_planes_pars_vertex:`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
#endif`,clipping_planes_vertex:`#if NUM_CLIPPING_PLANES > 0
	vClipPosition = - mvPosition.xyz;
#endif`,color_fragment:`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
	diffuseColor *= vColor;
#endif`,color_pars_fragment:`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
	varying vec4 vColor;
#endif`,color_pars_vertex:`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA ) || defined( USE_INSTANCING_COLOR ) || defined( USE_BATCHING_COLOR )
	varying vec4 vColor;
#endif`,color_vertex:`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA ) || defined( USE_INSTANCING_COLOR ) || defined( USE_BATCHING_COLOR )
	vColor = vec4( 1.0 );
#endif
#ifdef USE_COLOR_ALPHA
	vColor *= color;
#elif defined( USE_COLOR )
	vColor.rgb *= color;
#endif
#ifdef USE_INSTANCING_COLOR
	vColor.rgb *= instanceColor.rgb;
#endif
#ifdef USE_BATCHING_COLOR
	vColor *= getBatchingColor( getIndirectIndex( gl_DrawID ) );
#endif`,common:`#define PI 3.141592653589793
#define PI2 6.283185307179586
#define PI_HALF 1.5707963267948966
#define RECIPROCAL_PI 0.3183098861837907
#define RECIPROCAL_PI2 0.15915494309189535
#define EPSILON 1e-6
#ifndef saturate
#define saturate( a ) clamp( a, 0.0, 1.0 )
#endif
#define whiteComplement( a ) ( 1.0 - saturate( a ) )
float pow2( const in float x ) { return x*x; }
vec3 pow2( const in vec3 x ) { return x*x; }
float pow3( const in float x ) { return x*x*x; }
float pow4( const in float x ) { float x2 = x*x; return x2*x2; }
float max3( const in vec3 v ) { return max( max( v.x, v.y ), v.z ); }
float average( const in vec3 v ) { return dot( v, vec3( 0.3333333 ) ); }
highp float rand( const in vec2 uv ) {
	const highp float a = 12.9898, b = 78.233, c = 43758.5453;
	highp float dt = dot( uv.xy, vec2( a,b ) ), sn = mod( dt, PI );
	return fract( sin( sn ) * c );
}
#ifdef HIGH_PRECISION
	float precisionSafeLength( vec3 v ) { return length( v ); }
#else
	float precisionSafeLength( vec3 v ) {
		float maxComponent = max3( abs( v ) );
		return length( v / maxComponent ) * maxComponent;
	}
#endif
struct IncidentLight {
	vec3 color;
	vec3 direction;
	bool visible;
};
struct ReflectedLight {
	vec3 directDiffuse;
	vec3 directSpecular;
	vec3 indirectDiffuse;
	vec3 indirectSpecular;
};
#ifdef USE_ALPHAHASH
	varying vec3 vPosition;
#endif
vec3 transformDirection( in vec3 dir, in mat4 matrix ) {
	return normalize( ( matrix * vec4( dir, 0.0 ) ).xyz );
}
#define inverseTransformDirection transformDirectionByInverseViewMatrix
vec3 transformNormalByInverseViewMatrix( in vec3 normal, in mat4 viewMatrix ) {
	return normalize( ( vec4( normal, 0.0 ) * viewMatrix ).xyz );
}
vec3 transformDirectionByInverseViewMatrix( in vec3 dir, in mat4 viewMatrix ) {
	return normalize( ( vec4( dir, 0.0 ) * viewMatrix ).xyz );
}
bool isPerspectiveMatrix( mat4 m ) {
	return m[ 2 ][ 3 ] == - 1.0;
}
vec2 equirectUv( in vec3 dir ) {
	float u = atan( dir.z, dir.x ) * RECIPROCAL_PI2 + 0.5;
	float v = asin( clamp( dir.y, - 1.0, 1.0 ) ) * RECIPROCAL_PI + 0.5;
	return vec2( u, v );
}
vec3 BRDF_Lambert( const in vec3 diffuseColor ) {
	return RECIPROCAL_PI * diffuseColor;
}
vec3 F_Schlick( const in vec3 f0, const in float f90, const in float dotVH ) {
	float fresnel = exp2( ( - 5.55473 * dotVH - 6.98316 ) * dotVH );
	return f0 * ( 1.0 - fresnel ) + ( f90 * fresnel );
}
float F_Schlick( const in float f0, const in float f90, const in float dotVH ) {
	float fresnel = exp2( ( - 5.55473 * dotVH - 6.98316 ) * dotVH );
	return f0 * ( 1.0 - fresnel ) + ( f90 * fresnel );
} // validated`,defaultnormal_vertex:`vec3 transformedNormal = objectNormal;
#ifdef USE_TANGENT
	vec3 transformedTangent = objectTangent;
#endif
#ifdef USE_BATCHING
	mat3 bm = mat3( batchingMatrix );
	transformedNormal /= vec3( dot( bm[ 0 ], bm[ 0 ] ), dot( bm[ 1 ], bm[ 1 ] ), dot( bm[ 2 ], bm[ 2 ] ) );
	transformedNormal = bm * transformedNormal;
	#ifdef USE_TANGENT
		transformedTangent = bm * transformedTangent;
	#endif
#endif
#ifdef USE_INSTANCING
	mat3 im = mat3( instanceMatrix );
	transformedNormal /= vec3( dot( im[ 0 ], im[ 0 ] ), dot( im[ 1 ], im[ 1 ] ), dot( im[ 2 ], im[ 2 ] ) );
	transformedNormal = im * transformedNormal;
	#ifdef USE_TANGENT
		transformedTangent = im * transformedTangent;
	#endif
#endif
transformedNormal = normalMatrix * transformedNormal;
#ifdef FLIP_SIDED
	transformedNormal = - transformedNormal;
#endif
#ifdef USE_TANGENT
	transformedTangent = ( modelViewMatrix * vec4( transformedTangent, 0.0 ) ).xyz;
#endif`,displacementmap_pars_vertex:`#ifdef USE_DISPLACEMENTMAP
	uniform sampler2D displacementMap;
	uniform float displacementScale;
	uniform float displacementBias;
#endif`,displacementmap_vertex:`#ifdef USE_DISPLACEMENTMAP
	transformed += normalize( objectNormal ) * ( texture2D( displacementMap, vDisplacementMapUv ).x * displacementScale + displacementBias );
#endif`,emissivemap_fragment:`#ifdef USE_EMISSIVEMAP
	vec4 emissiveColor = texture2D( emissiveMap, vEmissiveMapUv );
	#ifdef DECODE_VIDEO_TEXTURE_EMISSIVE
		emissiveColor = sRGBTransferEOTF( emissiveColor );
	#endif
	totalEmissiveRadiance *= emissiveColor.rgb;
#endif`,emissivemap_pars_fragment:`#ifdef USE_EMISSIVEMAP
	uniform sampler2D emissiveMap;
#endif`,colorspace_fragment:`gl_FragColor = linearToOutputTexel( gl_FragColor );`,colorspace_pars_fragment:`vec4 LinearTransferOETF( in vec4 value ) {
	return value;
}
vec4 sRGBTransferEOTF( in vec4 value ) {
	return vec4( mix( pow( value.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), value.rgb * 0.0773993808, vec3( lessThanEqual( value.rgb, vec3( 0.04045 ) ) ) ), value.a );
}
vec4 sRGBTransferOETF( in vec4 value ) {
	return vec4( mix( pow( value.rgb, vec3( 0.41666 ) ) * 1.055 - vec3( 0.055 ), value.rgb * 12.92, vec3( lessThanEqual( value.rgb, vec3( 0.0031308 ) ) ) ), value.a );
}`,envmap_fragment:`#ifdef USE_ENVMAP
	#ifdef ENV_WORLDPOS
		vec3 cameraToFrag;
		if ( isOrthographic ) {
			cameraToFrag = normalize( vec3( - viewMatrix[ 0 ][ 2 ], - viewMatrix[ 1 ][ 2 ], - viewMatrix[ 2 ][ 2 ] ) );
		} else {
			cameraToFrag = normalize( vWorldPosition - cameraPosition );
		}
		vec3 worldNormal = transformNormalByInverseViewMatrix( normal, viewMatrix );
		#ifdef ENVMAP_MODE_REFLECTION
			vec3 reflectVec = reflect( cameraToFrag, worldNormal );
		#else
			vec3 reflectVec = refract( cameraToFrag, worldNormal, refractionRatio );
		#endif
	#else
		vec3 reflectVec = vReflect;
	#endif
	#ifdef ENVMAP_TYPE_CUBE
		vec4 envColor = textureCube( envMap, envMapRotation * reflectVec );
		#ifdef ENVMAP_BLENDING_MULTIPLY
			outgoingLight = mix( outgoingLight, outgoingLight * envColor.xyz, specularStrength * reflectivity );
		#elif defined( ENVMAP_BLENDING_MIX )
			outgoingLight = mix( outgoingLight, envColor.xyz, specularStrength * reflectivity );
		#elif defined( ENVMAP_BLENDING_ADD )
			outgoingLight += envColor.xyz * specularStrength * reflectivity;
		#endif
	#endif
#endif`,envmap_common_pars_fragment:`#ifdef USE_ENVMAP
	uniform float envMapIntensity;
	uniform mat3 envMapRotation;
	uniform samplerCube envMap;
	#ifdef ENVMAP_TYPE_PMREM
		float roughnessToMip( const in float roughness ) {
			float r = clamp( roughness, 0.0, 1.0 );
			return ENVMAP_MAX_LOD * r * ( 2.0 - r );
		}
	#endif
#endif`,envmap_pars_fragment:`#ifdef USE_ENVMAP
	uniform float reflectivity;
	#if defined( USE_BUMPMAP ) || defined( USE_NORMALMAP ) || defined( PHONG ) || defined( LAMBERT )
		#define ENV_WORLDPOS
	#endif
	#ifdef ENV_WORLDPOS
		varying vec3 vWorldPosition;
		uniform float refractionRatio;
	#else
		varying vec3 vReflect;
	#endif
#endif`,envmap_pars_vertex:`#ifdef USE_ENVMAP
	#if defined( USE_BUMPMAP ) || defined( USE_NORMALMAP ) || defined( PHONG ) || defined( LAMBERT )
		#define ENV_WORLDPOS
	#endif
	#ifdef ENV_WORLDPOS
		
		varying vec3 vWorldPosition;
	#else
		varying vec3 vReflect;
		uniform float refractionRatio;
	#endif
#endif`,envmap_physical_pars_fragment:`#ifdef USE_ENVMAP
	vec3 getIBLIrradiance( const in vec3 normal ) {
		#ifdef ENVMAP_TYPE_PMREM
			vec3 worldNormal = transformNormalByInverseViewMatrix( normal, viewMatrix );
			vec4 envMapColor = textureLod( envMap, envMapRotation * worldNormal, ENVMAP_MAX_LOD );
			return PI * envMapColor.rgb * envMapIntensity;
		#else
			return vec3( 0.0 );
		#endif
	}
	vec3 getIBLRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness ) {
		#ifdef ENVMAP_TYPE_PMREM
			vec3 reflectVec = reflect( - viewDir, normal );
			reflectVec = normalize( mix( reflectVec, normal, pow4( roughness ) ) );
			reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );
			vec4 envMapColor = textureLod( envMap, envMapRotation * reflectVec, roughnessToMip( roughness ) );
			return envMapColor.rgb * envMapIntensity;
		#else
			return vec3( 0.0 );
		#endif
	}
	#ifdef USE_RETROREFLECTION
		vec3 getIBLRetroRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness ) {
			#ifdef ENVMAP_TYPE_PMREM
				vec3 retroVec = normalize( mix( viewDir, normal, pow4( roughness ) ) );
				retroVec = transformDirectionByInverseViewMatrix( retroVec, viewMatrix );
				vec4 envMapColor = textureLod( envMap, envMapRotation * retroVec, roughnessToMip( roughness ) );
				return envMapColor.rgb * envMapIntensity;
			#else
				return vec3( 0.0 );
			#endif
		}
	#endif
	#ifdef USE_ANISOTROPY
		vec3 getIBLAnisotropyRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness, const in vec3 bitangent, const in float anisotropy ) {
			#ifdef ENVMAP_TYPE_PMREM
				vec3 bentNormal = cross( bitangent, viewDir );
				bentNormal = normalize( cross( bentNormal, bitangent ) );
				bentNormal = normalize( mix( bentNormal, normal, pow2( pow2( 1.0 - anisotropy * ( 1.0 - roughness ) ) ) ) );
				return getIBLRadiance( viewDir, bentNormal, roughness );
			#else
				return vec3( 0.0 );
			#endif
		}
		#ifdef USE_RETROREFLECTION
			vec3 getIBLAnisotropyRetroRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness, const in vec3 bitangent, const in float anisotropy ) {
				#ifdef ENVMAP_TYPE_PMREM
					vec3 bentNormal = cross( bitangent, viewDir );
					bentNormal = normalize( cross( bentNormal, bitangent ) );
					bentNormal = normalize( mix( bentNormal, normal, pow2( pow2( 1.0 - anisotropy * ( 1.0 - roughness ) ) ) ) );
					return getIBLRetroRadiance( viewDir, bentNormal, roughness );
				#else
					return vec3( 0.0 );
				#endif
			}
		#endif
	#endif
#endif`,envmap_vertex:`#ifdef USE_ENVMAP
	#ifdef ENV_WORLDPOS
		vWorldPosition = worldPosition.xyz;
	#else
		vec3 cameraToVertex;
		if ( isOrthographic ) {
			cameraToVertex = normalize( vec3( - viewMatrix[ 0 ][ 2 ], - viewMatrix[ 1 ][ 2 ], - viewMatrix[ 2 ][ 2 ] ) );
		} else {
			cameraToVertex = normalize( worldPosition.xyz - cameraPosition );
		}
		vec3 worldNormal = transformNormalByInverseViewMatrix( transformedNormal, viewMatrix );
		#ifdef ENVMAP_MODE_REFLECTION
			vReflect = reflect( cameraToVertex, worldNormal );
		#else
			vReflect = refract( cameraToVertex, worldNormal, refractionRatio );
		#endif
	#endif
#endif`,fog_vertex:`#ifdef USE_FOG
	vFogDepth = - mvPosition.z;
#endif`,fog_pars_vertex:`#ifdef USE_FOG
	varying float vFogDepth;
#endif`,fog_fragment:`#ifdef USE_FOG
	#ifdef FOG_EXP2
		float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
	#else
		float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
	#endif
	gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
#endif`,fog_pars_fragment:`#ifdef USE_FOG
	uniform vec3 fogColor;
	varying float vFogDepth;
	#ifdef FOG_EXP2
		uniform float fogDensity;
	#else
		uniform float fogNear;
		uniform float fogFar;
	#endif
#endif`,gradientmap_pars_fragment:`#ifdef USE_GRADIENTMAP
	uniform sampler2D gradientMap;
#endif
vec3 getGradientIrradiance( vec3 normal, vec3 lightDirection ) {
	float dotNL = dot( normal, lightDirection );
	vec2 coord = vec2( dotNL * 0.5 + 0.5, 0.0 );
	#ifdef USE_GRADIENTMAP
		return vec3( texture2D( gradientMap, coord ).r );
	#else
		vec2 fw = fwidth( coord ) * 0.5;
		return mix( vec3( 0.7 ), vec3( 1.0 ), smoothstep( 0.7 - fw.x, 0.7 + fw.x, coord.x ) );
	#endif
}`,lightmap_pars_fragment:`#ifdef USE_LIGHTMAP
	uniform sampler2D lightMap;
	uniform float lightMapIntensity;
#endif`,lights_lambert_fragment:`LambertMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularStrength = specularStrength;`,lights_lambert_pars_fragment:`varying vec3 vViewPosition;
struct LambertMaterial {
	vec3 diffuseColor;
	float specularStrength;
};
void RE_Direct_Lambert( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
void RE_IndirectDiffuse_Lambert( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_Lambert
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Lambert`,lights_pars_begin:`uniform bool receiveShadow;
uniform vec3 ambientLightColor;
#if defined( USE_LIGHT_PROBES )
	uniform vec3 lightProbe[ 9 ];
#endif
vec3 shGetIrradianceAt( in vec3 normal, in vec3 shCoefficients[ 9 ] ) {
	float x = normal.x, y = normal.y, z = normal.z;
	vec3 result = shCoefficients[ 0 ] * 0.886227;
	result += shCoefficients[ 1 ] * 2.0 * 0.511664 * y;
	result += shCoefficients[ 2 ] * 2.0 * 0.511664 * z;
	result += shCoefficients[ 3 ] * 2.0 * 0.511664 * x;
	result += shCoefficients[ 4 ] * 2.0 * 0.429043 * x * y;
	result += shCoefficients[ 5 ] * 2.0 * 0.429043 * y * z;
	result += shCoefficients[ 6 ] * ( 0.743125 * z * z - 0.247708 );
	result += shCoefficients[ 7 ] * 2.0 * 0.429043 * x * z;
	result += shCoefficients[ 8 ] * 0.429043 * ( x * x - y * y );
	return result;
}
vec3 getLightProbeIrradiance( const in vec3 lightProbe[ 9 ], const in vec3 normal ) {
	vec3 worldNormal = transformNormalByInverseViewMatrix( normal, viewMatrix );
	vec3 irradiance = shGetIrradianceAt( worldNormal, lightProbe );
	return irradiance;
}
vec3 getAmbientLightIrradiance( const in vec3 ambientLightColor ) {
	vec3 irradiance = ambientLightColor;
	return irradiance;
}
float getDistanceAttenuation( const in float lightDistance, const in float cutoffDistance, const in float decayExponent ) {
	float distanceFalloff = 1.0 / max( pow( lightDistance, decayExponent ), 0.01 );
	if ( cutoffDistance > 0.0 ) {
		distanceFalloff *= pow2( saturate( 1.0 - pow4( lightDistance / cutoffDistance ) ) );
	}
	return distanceFalloff;
}
float getSpotAttenuation( const in float coneCosine, const in float penumbraCosine, const in float angleCosine ) {
	return smoothstep( coneCosine, penumbraCosine, angleCosine );
}
#if NUM_SUN_LIGHTS > 0
	struct SunLight {
		vec3 direction;
		vec3 color;
	};
	uniform SunLight sunLights[ NUM_SUN_LIGHTS ];
	void getSunLightInfo( const in SunLight sunLight, out IncidentLight light ) {
		light.color = sunLight.color;
		light.direction = sunLight.direction;
		light.visible = true;
	}
#endif
#if NUM_DIR_LIGHTS > 0
	struct DirectionalLight {
		vec3 direction;
		vec3 color;
	};
	uniform DirectionalLight directionalLights[ NUM_DIR_LIGHTS ];
	void getDirectionalLightInfo( const in DirectionalLight directionalLight, out IncidentLight light ) {
		light.color = directionalLight.color;
		light.direction = directionalLight.direction;
		light.visible = true;
	}
#endif
#if NUM_POINT_LIGHTS > 0
	struct PointLight {
		vec3 position;
		vec3 color;
		float distance;
		float decay;
	};
	uniform PointLight pointLights[ NUM_POINT_LIGHTS ];
	void getPointLightInfo( const in PointLight pointLight, const in vec3 geometryPosition, out IncidentLight light ) {
		vec3 lVector = pointLight.position - geometryPosition;
		light.direction = normalize( lVector );
		float lightDistance = length( lVector );
		light.color = pointLight.color;
		light.color *= getDistanceAttenuation( lightDistance, pointLight.distance, pointLight.decay );
		light.visible = ( light.color != vec3( 0.0 ) );
	}
#endif
#if NUM_SPOT_LIGHTS > 0
	struct SpotLight {
		vec3 position;
		vec3 direction;
		vec3 color;
		float distance;
		float decay;
		float coneCos;
		float penumbraCos;
	};
	uniform SpotLight spotLights[ NUM_SPOT_LIGHTS ];
	void getSpotLightInfo( const in SpotLight spotLight, const in vec3 geometryPosition, out IncidentLight light ) {
		vec3 lVector = spotLight.position - geometryPosition;
		light.direction = normalize( lVector );
		float angleCos = dot( light.direction, spotLight.direction );
		float spotAttenuation = getSpotAttenuation( spotLight.coneCos, spotLight.penumbraCos, angleCos );
		if ( spotAttenuation > 0.0 ) {
			float lightDistance = length( lVector );
			light.color = spotLight.color * spotAttenuation;
			light.color *= getDistanceAttenuation( lightDistance, spotLight.distance, spotLight.decay );
			light.visible = ( light.color != vec3( 0.0 ) );
		} else {
			light.color = vec3( 0.0 );
			light.visible = false;
		}
	}
#endif
#if NUM_RECT_AREA_LIGHTS > 0
	struct RectAreaLight {
		vec3 color;
		vec3 position;
		vec3 halfWidth;
		vec3 halfHeight;
	};
	uniform sampler2D ltc_1;	uniform sampler2D ltc_2;
	uniform RectAreaLight rectAreaLights[ NUM_RECT_AREA_LIGHTS ];
#endif
#if NUM_HEMI_LIGHTS > 0
	struct HemisphereLight {
		vec3 direction;
		vec3 skyColor;
		vec3 groundColor;
	};
	uniform HemisphereLight hemisphereLights[ NUM_HEMI_LIGHTS ];
	vec3 getHemisphereLightIrradiance( const in HemisphereLight hemiLight, const in vec3 normal ) {
		float dotNL = dot( normal, hemiLight.direction );
		float hemiDiffuseWeight = 0.5 * dotNL + 0.5;
		vec3 irradiance = mix( hemiLight.groundColor, hemiLight.skyColor, hemiDiffuseWeight );
		return irradiance;
	}
#endif
#include <lightprobes_pars_fragment>`,lights_toon_fragment:`ToonMaterial material;
material.diffuseColor = diffuseColor.rgb;`,lights_toon_pars_fragment:`varying vec3 vViewPosition;
struct ToonMaterial {
	vec3 diffuseColor;
};
void RE_Direct_Toon( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
	vec3 irradiance = getGradientIrradiance( geometryNormal, directLight.direction ) * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
void RE_IndirectDiffuse_Toon( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_Toon
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Toon`,lights_phong_fragment:`BlinnPhongMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularColor = specular;
material.specularShininess = shininess;
material.specularStrength = specularStrength;`,lights_phong_pars_fragment:`varying vec3 vViewPosition;
struct BlinnPhongMaterial {
	vec3 diffuseColor;
	vec3 specularColor;
	float specularShininess;
	float specularStrength;
};
void RE_Direct_BlinnPhong( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in BlinnPhongMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
	reflectedLight.directSpecular += irradiance * BRDF_BlinnPhong( directLight.direction, geometryViewDir, geometryNormal, material.specularColor, material.specularShininess ) * material.specularStrength;
}
void RE_IndirectDiffuse_BlinnPhong( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in BlinnPhongMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_BlinnPhong
#define RE_IndirectDiffuse		RE_IndirectDiffuse_BlinnPhong`,lights_physical_fragment:`PhysicalMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.diffuseContribution = diffuseColor.rgb * ( 1.0 - metalnessFactor );
material.metalness = metalnessFactor;
vec3 dxy = max( abs( dFdx( nonPerturbedNormal ) ), abs( dFdy( nonPerturbedNormal ) ) );
float geometryRoughness = max( max( dxy.x, dxy.y ), dxy.z );
material.roughness = max( roughnessFactor, 0.045 );
material.roughness += geometryRoughness;
material.roughness = min( material.roughness, 1.0 );
#ifdef USE_DIFFUSE_ROUGHNESS
	float diffuseRoughnessFactor = diffuseRoughness;
	#ifdef USE_DIFFUSE_ROUGHNESSMAP
		diffuseRoughnessFactor *= texture2D( diffuseRoughnessMap, vDiffuseRoughnessMapUv ).r;
	#endif
	material.diffuseRoughness = saturate( diffuseRoughnessFactor );
#endif
#ifdef IOR
	material.ior = ior;
	#ifdef USE_SPECULAR
		float specularIntensityFactor = specularIntensity;
		vec3 specularColorFactor = specularColor;
		#ifdef USE_SPECULAR_COLORMAP
			specularColorFactor *= texture2D( specularColorMap, vSpecularColorMapUv ).rgb;
		#endif
		#ifdef USE_SPECULAR_INTENSITYMAP
			specularIntensityFactor *= texture2D( specularIntensityMap, vSpecularIntensityMapUv ).a;
		#endif
		material.specularF90 = mix( specularIntensityFactor, 1.0, metalnessFactor );
	#else
		float specularIntensityFactor = 1.0;
		vec3 specularColorFactor = vec3( 1.0 );
		material.specularF90 = 1.0;
	#endif
	material.specularColor = min( pow2( ( material.ior - 1.0 ) / ( material.ior + 1.0 ) ) * specularColorFactor, vec3( 1.0 ) ) * specularIntensityFactor;
	material.specularColorBlended = mix( material.specularColor, diffuseColor.rgb, metalnessFactor );
#else
	material.specularColor = vec3( 0.04 );
	material.specularColorBlended = mix( material.specularColor, diffuseColor.rgb, metalnessFactor );
	material.specularF90 = 1.0;
#endif
#ifdef USE_CLEARCOAT
	material.clearcoat = clearcoat;
	material.clearcoatRoughness = clearcoatRoughness;
	material.clearcoatF0 = vec3( 0.04 );
	material.clearcoatF90 = 1.0;
	#ifdef USE_CLEARCOATMAP
		material.clearcoat *= texture2D( clearcoatMap, vClearcoatMapUv ).x;
	#endif
	#ifdef USE_CLEARCOAT_ROUGHNESSMAP
		material.clearcoatRoughness *= texture2D( clearcoatRoughnessMap, vClearcoatRoughnessMapUv ).y;
	#endif
	material.clearcoat = saturate( material.clearcoat );	material.clearcoatRoughness = max( material.clearcoatRoughness, 0.045 );
	material.clearcoatRoughness += geometryRoughness;
	material.clearcoatRoughness = min( material.clearcoatRoughness, 1.0 );
#endif
#ifdef USE_DISPERSION
	material.dispersion = dispersion;
#endif
#ifdef USE_RETROREFLECTION
	material.retroreflectivity = retroreflectivity;
#endif
#ifdef USE_IRIDESCENCE
	material.iridescence = iridescence;
	material.iridescenceIOR = iridescenceIOR;
	#ifdef USE_IRIDESCENCEMAP
		material.iridescence *= texture2D( iridescenceMap, vIridescenceMapUv ).r;
	#endif
	#ifdef USE_IRIDESCENCE_THICKNESSMAP
		material.iridescenceThickness = (iridescenceThicknessMaximum - iridescenceThicknessMinimum) * texture2D( iridescenceThicknessMap, vIridescenceThicknessMapUv ).g + iridescenceThicknessMinimum;
	#else
		material.iridescenceThickness = iridescenceThicknessMaximum;
	#endif
#endif
#ifdef USE_SHEEN
	material.sheenColor = sheenColor;
	#ifdef USE_SHEEN_COLORMAP
		material.sheenColor *= texture2D( sheenColorMap, vSheenColorMapUv ).rgb;
	#endif
	material.sheenRoughness = clamp( sheenRoughness, 0.0001, 1.0 );
	#ifdef USE_SHEEN_ROUGHNESSMAP
		material.sheenRoughness *= texture2D( sheenRoughnessMap, vSheenRoughnessMapUv ).a;
	#endif
#endif
#ifdef USE_ANISOTROPY
	#ifdef USE_ANISOTROPYMAP
		mat2 anisotropyMat = mat2( anisotropyVector.x, anisotropyVector.y, - anisotropyVector.y, anisotropyVector.x );
		vec3 anisotropyPolar = texture2D( anisotropyMap, vAnisotropyMapUv ).rgb;
		vec2 anisotropyV = anisotropyMat * normalize( 2.0 * anisotropyPolar.rg - vec2( 1.0 ) ) * anisotropyPolar.b;
	#else
		vec2 anisotropyV = anisotropyVector;
	#endif
	material.anisotropy = length( anisotropyV );
	if( material.anisotropy == 0.0 ) {
		anisotropyV = vec2( 1.0, 0.0 );
	} else {
		anisotropyV /= material.anisotropy;
		material.anisotropy = saturate( material.anisotropy );
	}
	material.alphaT = mix( pow2( material.roughness ), 1.0, pow2( material.anisotropy ) );
	material.anisotropyT = tbn[ 0 ] * anisotropyV.x + tbn[ 1 ] * anisotropyV.y;
	material.anisotropyB = tbn[ 1 ] * anisotropyV.x - tbn[ 0 ] * anisotropyV.y;
#endif`,lights_physical_pars_fragment:`uniform sampler2D dfgLUT;
struct PhysicalMaterial {
	vec3 diffuseColor;
	vec3 diffuseContribution;
	vec3 specularColor;
	vec3 specularColorBlended;
	float roughness;
	float metalness;
	float specularF90;
	float dispersion;
	vec2 dfg;
	vec3 multiScatteringCompensation;
	#ifdef USE_DIFFUSE_ROUGHNESS
		float diffuseRoughness;
	#endif
	#ifdef USE_RETROREFLECTION
		float retroreflectivity;
	#endif
	#ifdef USE_CLEARCOAT
		float clearcoat;
		float clearcoatRoughness;
		vec3 clearcoatF0;
		float clearcoatF90;
	#endif
	#ifdef USE_IRIDESCENCE
		float iridescence;
		float iridescenceIOR;
		float iridescenceThickness;
		vec3 iridescenceFresnel;
		vec3 iridescenceF0Dielectric;
		vec3 iridescenceF0Metallic;
	#endif
	#ifdef USE_SHEEN
		vec3 sheenColor;
		float sheenRoughness;
	#endif
	#ifdef IOR
		float ior;
	#endif
	#ifdef USE_TRANSMISSION
		float transmission;
		float transmissionAlpha;
		float thickness;
		float attenuationDistance;
		vec3 attenuationColor;
	#endif
	#ifdef USE_ANISOTROPY
		float anisotropy;
		float alphaT;
		vec3 anisotropyT;
		vec3 anisotropyB;
	#endif
};
vec3 clearcoatSpecularDirect = vec3( 0.0 );
vec3 clearcoatSpecularIndirect = vec3( 0.0 );
vec3 sheenSpecularDirect = vec3( 0.0 );
vec3 sheenSpecularIndirect = vec3(0.0 );
vec3 Schlick_to_F0( const in vec3 f, const in float f90, const in float dotVH ) {
    float x = clamp( 1.0 - dotVH, 0.0, 1.0 );
    float x2 = x * x;
    float x5 = clamp( x * x2 * x2, 0.0, 0.9999 );
    return ( f - vec3( f90 ) * x5 ) / ( 1.0 - x5 );
}
#ifdef USE_DIFFUSE_ROUGHNESS
	const float EON_EPSILON = 1e-7;
	float FON_DirectionalAlbedo( const in float mu, const in float roughness, const in float A ) {
		float muComp = 1.0 - mu;
		float gOverPi = muComp * ( 0.0571085289 + muComp * ( 0.491881867 + muComp * ( - 0.332181442 + muComp * 0.0714429953 ) ) );
		return A * ( 1.0 + roughness * gOverPi );
	}
	vec3 BRDF_EON( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in vec3 diffuseColor, const in float roughness ) {
		vec3 rho = saturate( diffuseColor );
		if ( roughness <= EON_EPSILON ) return BRDF_Lambert( rho );
		float dotNL = saturate( dot( normal, lightDir ) );
		float dotNV = saturate( dot( normal, viewDir ) );
		float s = dot( lightDir, viewDir ) - dotNL * dotNV;
		float sOverT = ( s > 0.0 ) ? s / max( max( dotNL, dotNV ), EON_EPSILON ) : s;
		float A = 1.0 / ( 1.0 + ( 0.5 - 2.0 / ( 3.0 * PI ) ) * roughness );
		vec3 singleScatter = rho * RECIPROCAL_PI * A * ( 1.0 + roughness * sOverT );
		float averageAlbedo = A * ( 1.0 + ( 2.0 / 3.0 - 28.0 / ( 15.0 * PI ) ) * roughness );
		float albedoV = FON_DirectionalAlbedo( dotNV, roughness, A );
		float albedoL = FON_DirectionalAlbedo( dotNL, roughness, A );
		vec3 rhoMultiScatter = rho * rho * averageAlbedo / max( vec3( EON_EPSILON ), vec3( 1.0 ) - rho * ( 1.0 - averageAlbedo ) );
		vec3 multiScatter = rhoMultiScatter * RECIPROCAL_PI
			* max( EON_EPSILON, 1.0 - albedoV )
			* max( EON_EPSILON, 1.0 - albedoL )
			/ max( EON_EPSILON, 1.0 - averageAlbedo );
		return singleScatter + multiScatter;
	}
	vec3 EON_DirectionalAlbedo( const in vec3 diffuseColor, const in float roughness, const in float dotNV ) {
		vec3 rho = saturate( diffuseColor );
		if ( roughness <= EON_EPSILON ) return rho;
		float A = 1.0 / ( 1.0 + ( 0.5 - 2.0 / ( 3.0 * PI ) ) * roughness );
		float directionalAlbedo = FON_DirectionalAlbedo( dotNV, roughness, A );
		float averageAlbedo = A * ( 1.0 + ( 2.0 / 3.0 - 28.0 / ( 15.0 * PI ) ) * roughness );
		vec3 rhoMultiScatter = rho * rho * averageAlbedo / max( vec3( EON_EPSILON ), vec3( 1.0 ) - rho * ( 1.0 - averageAlbedo ) );
		return rho * directionalAlbedo + rhoMultiScatter * ( 1.0 - directionalAlbedo );
	}
#endif
float V_GGX_SmithCorrelated( const in float alpha, const in float dotNL, const in float dotNV ) {
	float a2 = pow2( alpha );
	float gv = dotNL * sqrt( a2 + ( 1.0 - a2 ) * pow2( dotNV ) );
	float gl = dotNV * sqrt( a2 + ( 1.0 - a2 ) * pow2( dotNL ) );
	return 0.5 / max( gv + gl, EPSILON );
}
float D_GGX( const in float alpha, const in float dotNH ) {
	float a2 = pow2( alpha );
	float denom = pow2( dotNH ) * ( a2 - 1.0 ) + 1.0;
	return RECIPROCAL_PI * a2 / pow2( denom );
}
#ifdef USE_ANISOTROPY
	float V_GGX_SmithCorrelated_Anisotropic( const in float alphaT, const in float alphaB, const in float dotTV, const in float dotBV, const in float dotTL, const in float dotBL, const in float dotNV, const in float dotNL ) {
		float gv = dotNL * length( vec3( alphaT * dotTV, alphaB * dotBV, dotNV ) );
		float gl = dotNV * length( vec3( alphaT * dotTL, alphaB * dotBL, dotNL ) );
		return 0.5 / max( gv + gl, EPSILON );
	}
	float D_GGX_Anisotropic( const in float alphaT, const in float alphaB, const in float dotNH, const in float dotTH, const in float dotBH ) {
		float a2 = alphaT * alphaB;
		highp vec3 v = vec3( alphaB * dotTH, alphaT * dotBH, a2 * dotNH );
		highp float v2 = dot( v, v );
		float w2 = a2 / v2;
		return RECIPROCAL_PI * a2 * pow2 ( w2 );
	}
#endif
#ifdef USE_CLEARCOAT
	vec3 BRDF_GGX_Clearcoat( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in PhysicalMaterial material) {
		vec3 f0 = material.clearcoatF0;
		float f90 = material.clearcoatF90;
		float roughness = max( material.clearcoatRoughness, 0.045 );
		float alpha = pow2( roughness );
		vec3 halfDir = normalize( lightDir + viewDir );
		float dotNL = saturate( dot( normal, lightDir ) );
		float dotNV = saturate( dot( normal, viewDir ) );
		float dotNH = saturate( dot( normal, halfDir ) );
		float dotVH = saturate( dot( viewDir, halfDir ) );
		vec3 F = F_Schlick( f0, f90, dotVH );
		float V = V_GGX_SmithCorrelated( alpha, dotNL, dotNV );
		float D = D_GGX( alpha, dotNH );
		return F * ( V * D );
	}
#endif
vec3 BRDF_GGX( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in PhysicalMaterial material ) {
	vec3 f0 = material.specularColorBlended;
	float f90 = material.specularF90;
	float roughness = max( material.roughness, 0.045 );
	float alpha = pow2( roughness );
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNL = saturate( dot( normal, lightDir ) );
	float dotNV = saturate( dot( normal, viewDir ) );
	float dotNH = saturate( dot( normal, halfDir ) );
	float dotVH = saturate( dot( viewDir, halfDir ) );
	vec3 F = F_Schlick( f0, f90, dotVH );
	#ifdef USE_IRIDESCENCE
		F = mix( F, material.iridescenceFresnel, material.iridescence );
	#endif
	#ifdef USE_ANISOTROPY
		float dotTL = dot( material.anisotropyT, lightDir );
		float dotTV = dot( material.anisotropyT, viewDir );
		float dotTH = dot( material.anisotropyT, halfDir );
		float dotBL = dot( material.anisotropyB, lightDir );
		float dotBV = dot( material.anisotropyB, viewDir );
		float dotBH = dot( material.anisotropyB, halfDir );
		float alphaT = max( material.alphaT, alpha );
		float V = V_GGX_SmithCorrelated_Anisotropic( alphaT, alpha, dotTV, dotBV, dotTL, dotBL, dotNV, dotNL );
		float D = D_GGX_Anisotropic( alphaT, alpha, dotNH, dotTH, dotBH );
	#else
		float V = V_GGX_SmithCorrelated( alpha, dotNL, dotNV );
		float D = D_GGX( alpha, dotNH );
	#endif
	return F * ( V * D );
}
vec2 LTC_Uv( const in vec3 N, const in vec3 V, const in float roughness ) {
	const float LUT_SIZE = 64.0;
	const float LUT_SCALE = ( LUT_SIZE - 1.0 ) / LUT_SIZE;
	const float LUT_BIAS = 0.5 / LUT_SIZE;
	float dotNV = saturate( dot( N, V ) );
	vec2 uv = vec2( roughness, sqrt( 1.0 - dotNV ) );
	uv = uv * LUT_SCALE + LUT_BIAS;
	return uv;
}
float LTC_ClippedSphereFormFactor( const in vec3 f ) {
	float l = length( f );
	return max( ( l * l + f.z ) / ( l + 1.0 ), 0.0 );
}
vec3 LTC_EdgeVectorFormFactor( const in vec3 v1, const in vec3 v2 ) {
	float x = dot( v1, v2 );
	float y = abs( x );
	float a = 0.8543985 + ( 0.4965155 + 0.0145206 * y ) * y;
	float b = 3.4175940 + ( 4.1616724 + y ) * y;
	float v = a / b;
	float theta_sintheta = ( x > 0.0 ) ? v : 0.5 * inversesqrt( max( 1.0 - x * x, 1e-7 ) ) - v;
	return cross( v1, v2 ) * theta_sintheta;
}
vec3 LTC_Evaluate( const in vec3 N, const in vec3 V, const in vec3 P, const in mat3 mInv, const in vec3 rectCoords[ 4 ] ) {
	vec3 v1 = rectCoords[ 1 ] - rectCoords[ 0 ];
	vec3 v2 = rectCoords[ 3 ] - rectCoords[ 0 ];
	vec3 lightNormal = cross( v1, v2 );
	if( dot( lightNormal, P - rectCoords[ 0 ] ) < 0.0 ) return vec3( 0.0 );
	vec3 T1, T2;
	T1 = normalize( V - N * dot( V, N ) );
	T2 = - cross( N, T1 );
	mat3 mat = mInv * transpose( mat3( T1, T2, N ) );
	vec3 coords[ 4 ];
	coords[ 0 ] = mat * ( rectCoords[ 0 ] - P );
	coords[ 1 ] = mat * ( rectCoords[ 1 ] - P );
	coords[ 2 ] = mat * ( rectCoords[ 2 ] - P );
	coords[ 3 ] = mat * ( rectCoords[ 3 ] - P );
	coords[ 0 ] = normalize( coords[ 0 ] );
	coords[ 1 ] = normalize( coords[ 1 ] );
	coords[ 2 ] = normalize( coords[ 2 ] );
	coords[ 3 ] = normalize( coords[ 3 ] );
	vec3 vectorFormFactor = vec3( 0.0 );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 0 ], coords[ 1 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 1 ], coords[ 2 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 2 ], coords[ 3 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 3 ], coords[ 0 ] );
	float result = LTC_ClippedSphereFormFactor( vectorFormFactor );
	return vec3( result );
}
#if defined( USE_SHEEN )
float D_Charlie( float roughness, float dotNH ) {
	float alpha = pow2( roughness );
	float invAlpha = 1.0 / alpha;
	float cos2h = dotNH * dotNH;
	float sin2h = max( 1.0 - cos2h, 0.0078125 );
	return ( 2.0 + invAlpha ) * pow( sin2h, invAlpha * 0.5 ) / ( 2.0 * PI );
}
float V_Neubelt( float dotNV, float dotNL ) {
	return saturate( 1.0 / ( 4.0 * ( dotNL + dotNV - dotNL * dotNV ) ) );
}
vec3 BRDF_Sheen( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, vec3 sheenColor, const in float sheenRoughness ) {
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNL = saturate( dot( normal, lightDir ) );
	float dotNV = saturate( dot( normal, viewDir ) );
	float dotNH = saturate( dot( normal, halfDir ) );
	float D = D_Charlie( sheenRoughness, dotNH );
	float V = V_Neubelt( dotNV, dotNL );
	return sheenColor * ( D * V );
}
#endif
float IBLSheenBRDF( const in vec3 normal, const in vec3 viewDir, const in float roughness ) {
	float dotNV = saturate( dot( normal, viewDir ) );
	float r2 = roughness * roughness;
	float rInv = 1.0 / ( roughness + 0.1 );
	float a = -1.9362 + 1.0678 * roughness + 0.4573 * r2 - 0.8469 * rInv;
	float b = -0.6014 + 0.5538 * roughness - 0.4670 * r2 - 0.1255 * rInv;
	float DG = exp( a * dotNV + b );
	return saturate( DG );
}
vec3 EnvironmentBRDF( const in vec3 normal, const in vec3 viewDir, const in vec3 specularColor, const in float specularF90, const in float roughness ) {
	float dotNV = saturate( dot( normal, viewDir ) );
	vec2 fab = texture2D( dfgLUT, vec2( roughness, dotNV ) ).rg;
	return specularColor * fab.x + specularF90 * fab.y;
}
#ifdef USE_IRIDESCENCE
void computeMultiscatteringIridescence( const in vec2 fab, const in vec3 specularColor, const in float specularF90, const in float iridescence, const in vec3 iridescenceF0, inout vec3 singleScatter, inout vec3 multiScatter ) {
#else
void computeMultiscattering( const in vec2 fab, const in vec3 specularColor, const in float specularF90, inout vec3 singleScatter, inout vec3 multiScatter ) {
#endif
	#ifdef USE_IRIDESCENCE
		vec3 Fr = mix( specularColor, iridescenceF0, iridescence );
	#else
		vec3 Fr = specularColor;
	#endif
	vec3 FssEss = Fr * fab.x + specularF90 * fab.y;
	float Ess = fab.x + fab.y;
	float Ems = 1.0 - Ess;
	vec3 Favg = Fr + ( 1.0 - Fr ) * 0.047619;	vec3 Fms = FssEss * Favg / ( 1.0 - Ems * Favg );
	singleScatter += FssEss;
	multiScatter += Fms * Ems;
}
#if NUM_RECT_AREA_LIGHTS > 0
	void RE_Direct_RectArea_Physical( const in RectAreaLight rectAreaLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
		vec3 normal = geometryNormal;
		vec3 viewDir = geometryViewDir;
		vec3 position = geometryPosition;
		vec3 lightPos = rectAreaLight.position;
		vec3 halfWidth = rectAreaLight.halfWidth;
		vec3 halfHeight = rectAreaLight.halfHeight;
		vec3 lightColor = rectAreaLight.color;
		float roughness = material.roughness;
		vec3 rectCoords[ 4 ];
		rectCoords[ 0 ] = lightPos + halfWidth - halfHeight;		rectCoords[ 1 ] = lightPos - halfWidth - halfHeight;
		rectCoords[ 2 ] = lightPos - halfWidth + halfHeight;
		rectCoords[ 3 ] = lightPos + halfWidth + halfHeight;
		vec2 uv = LTC_Uv( normal, viewDir, roughness );
		vec4 t1 = texture2D( ltc_1, uv );
		vec4 t2 = texture2D( ltc_2, uv );
		mat3 mInv = mat3(
			vec3( t1.x, 0, t1.y ),
			vec3(    0, 1,    0 ),
			vec3( t1.z, 0, t1.w )
		);
		vec3 fresnel = ( material.specularColorBlended * t2.x + ( material.specularF90 - material.specularColorBlended ) * t2.y );
		reflectedLight.directSpecular += lightColor * fresnel * LTC_Evaluate( normal, viewDir, position, mInv, rectCoords );
		reflectedLight.directDiffuse += lightColor * material.diffuseContribution * LTC_Evaluate( normal, viewDir, position, mat3( 1.0 ), rectCoords );
		#ifdef USE_CLEARCOAT
			vec3 Ncc = geometryClearcoatNormal;
			vec2 uvClearcoat = LTC_Uv( Ncc, viewDir, material.clearcoatRoughness );
			vec4 t1Clearcoat = texture2D( ltc_1, uvClearcoat );
			vec4 t2Clearcoat = texture2D( ltc_2, uvClearcoat );
			mat3 mInvClearcoat = mat3(
				vec3( t1Clearcoat.x, 0, t1Clearcoat.y ),
				vec3(             0, 1,             0 ),
				vec3( t1Clearcoat.z, 0, t1Clearcoat.w )
			);
			vec3 fresnelClearcoat = material.clearcoatF0 * t2Clearcoat.x + ( material.clearcoatF90 - material.clearcoatF0 ) * t2Clearcoat.y;
			clearcoatSpecularDirect += lightColor * fresnelClearcoat * LTC_Evaluate( Ncc, viewDir, position, mInvClearcoat, rectCoords );
		#endif
	}
#endif
void RE_Direct_Physical( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	#ifdef USE_CLEARCOAT
		float dotNLcc = saturate( dot( geometryClearcoatNormal, directLight.direction ) );
		vec3 ccIrradiance = dotNLcc * directLight.color;
		clearcoatSpecularDirect += ccIrradiance * BRDF_GGX_Clearcoat( directLight.direction, geometryViewDir, geometryClearcoatNormal, material );
	#endif
	#ifdef USE_SHEEN
 
 		sheenSpecularDirect += irradiance * BRDF_Sheen( directLight.direction, geometryViewDir, geometryNormal, material.sheenColor, material.sheenRoughness );
 
 		float sheenAlbedoV = IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness );
 		float sheenAlbedoL = IBLSheenBRDF( geometryNormal, directLight.direction, material.sheenRoughness );
 
 		float sheenEnergyComp = 1.0 - max3( material.sheenColor ) * max( sheenAlbedoV, sheenAlbedoL );
 
 		irradiance *= sheenEnergyComp;
 
 	#endif
	vec3 specularBRDF = BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );
	#ifdef USE_RETROREFLECTION
		vec3 retroViewDir = reflect( - geometryViewDir, geometryNormal );
		vec3 retroSpecularBRDF = BRDF_GGX( directLight.direction, retroViewDir, geometryNormal, material );
		specularBRDF = mix( specularBRDF, retroSpecularBRDF, saturate( material.retroreflectivity ) );
	#endif
	reflectedLight.directSpecular += irradiance * specularBRDF * material.multiScatteringCompensation;
	vec3 halfDir = normalize( directLight.direction + geometryViewDir );
	float dotVH = saturate( dot( geometryViewDir, halfDir ) );
	vec3 F = F_Schlick( material.specularColor, material.specularF90, dotVH );
	#ifdef USE_RETROREFLECTION
		vec3 retroHalfDir = normalize( directLight.direction + retroViewDir );
		float dotRetroVH = saturate( dot( retroViewDir, retroHalfDir ) );
		vec3 retroF = F_Schlick( material.specularColor, material.specularF90, dotRetroVH );
		F = mix( F, retroF, saturate( material.retroreflectivity ) );
	#endif
	#ifdef USE_DIFFUSE_ROUGHNESS
		vec3 diffuseBRDF = BRDF_EON( directLight.direction, geometryViewDir, geometryNormal, material.diffuseColor, material.diffuseRoughness ) * ( 1.0 - material.metalness );
	#else
		vec3 diffuseBRDF = BRDF_Lambert( material.diffuseContribution );
	#endif
	reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );
}
void RE_IndirectDiffuse_Physical( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	vec3 singleScattering = vec3( 0.0 );
	vec3 multiScattering = vec3( 0.0 );
	#ifdef USE_IRIDESCENCE
		computeMultiscatteringIridescence( material.dfg, material.specularColor, material.specularF90, material.iridescence, material.iridescenceF0Dielectric, singleScattering, multiScattering );
	#else
		computeMultiscattering( material.dfg, material.specularColor, material.specularF90, singleScattering, multiScattering );
	#endif
	#ifdef USE_DIFFUSE_ROUGHNESS
		float dotNV = saturate( dot( geometryNormal, geometryViewDir ) );
		vec3 diffuseAlbedo = EON_DirectionalAlbedo( material.diffuseColor, material.diffuseRoughness, dotNV ) * ( 1.0 - material.metalness );
		vec3 diffuse = irradiance * RECIPROCAL_PI * diffuseAlbedo * ( 1.0 - singleScattering - multiScattering );
	#else
		vec3 diffuse = irradiance * BRDF_Lambert( material.diffuseContribution ) * ( 1.0 - singleScattering - multiScattering );
	#endif
	#ifdef USE_SHEEN
		float sheenAlbedo = IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness );
		sheenSpecularIndirect += irradiance * material.sheenColor * sheenAlbedo * RECIPROCAL_PI;
		float sheenEnergyComp = 1.0 - max3( material.sheenColor ) * sheenAlbedo;
		diffuse *= sheenEnergyComp;
	#endif
	reflectedLight.indirectDiffuse += diffuse;
}
void RE_IndirectSpecular_Physical( const in vec3 radiance, const in vec3 irradiance, const in vec3 clearcoatRadiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
	#ifdef USE_CLEARCOAT
		clearcoatSpecularIndirect += clearcoatRadiance * EnvironmentBRDF( geometryClearcoatNormal, geometryViewDir, material.clearcoatF0, material.clearcoatF90, material.clearcoatRoughness );
	#endif
	#ifdef USE_SHEEN
		sheenSpecularIndirect += irradiance * material.sheenColor * IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness ) * RECIPROCAL_PI;
 	#endif
	vec3 singleScatteringDielectric = vec3( 0.0 );
	vec3 multiScatteringDielectric = vec3( 0.0 );
	vec3 singleScatteringMetallic = vec3( 0.0 );
	vec3 multiScatteringMetallic = vec3( 0.0 );
	#ifdef USE_IRIDESCENCE
		computeMultiscatteringIridescence( material.dfg, material.specularColor, material.specularF90, material.iridescence, material.iridescenceF0Dielectric, singleScatteringDielectric, multiScatteringDielectric );
		computeMultiscatteringIridescence( material.dfg, material.diffuseColor, material.specularF90, material.iridescence, material.iridescenceF0Metallic, singleScatteringMetallic, multiScatteringMetallic );
	#else
		computeMultiscattering( material.dfg, material.specularColor, material.specularF90, singleScatteringDielectric, multiScatteringDielectric );
		computeMultiscattering( material.dfg, material.diffuseColor, material.specularF90, singleScatteringMetallic, multiScatteringMetallic );
	#endif
	vec3 singleScattering = mix( singleScatteringDielectric, singleScatteringMetallic, material.metalness );
	vec3 multiScattering = mix( multiScatteringDielectric, multiScatteringMetallic, material.metalness );
	vec3 totalScatteringDielectric = singleScatteringDielectric + multiScatteringDielectric;
	#ifdef USE_DIFFUSE_ROUGHNESS
		float dotNV = saturate( dot( geometryNormal, geometryViewDir ) );
		vec3 diffuse = EON_DirectionalAlbedo( material.diffuseColor, material.diffuseRoughness, dotNV ) * ( 1.0 - material.metalness ) * ( 1.0 - totalScatteringDielectric );
	#else
		vec3 diffuse = material.diffuseContribution * ( 1.0 - totalScatteringDielectric );
	#endif
	vec3 cosineWeightedIrradiance = irradiance * RECIPROCAL_PI;
	vec3 indirectSpecular = radiance * singleScattering;
	indirectSpecular += multiScattering * cosineWeightedIrradiance;
	vec3 indirectDiffuse = diffuse * cosineWeightedIrradiance;
	#ifdef USE_SHEEN
		float sheenAlbedo = IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness );
		float sheenEnergyComp = 1.0 - max3( material.sheenColor ) * sheenAlbedo;
		indirectSpecular *= sheenEnergyComp;
		indirectDiffuse *= sheenEnergyComp;
	#endif
	reflectedLight.indirectSpecular += indirectSpecular;
	reflectedLight.indirectDiffuse += indirectDiffuse;
}
#define RE_Direct				RE_Direct_Physical
#define RE_Direct_RectArea		RE_Direct_RectArea_Physical
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Physical
#define RE_IndirectSpecular		RE_IndirectSpecular_Physical
float computeSpecularOcclusion( const in float dotNV, const in float ambientOcclusion, const in float roughness ) {
	return saturate( pow( dotNV + ambientOcclusion, exp2( - 16.0 * roughness - 1.0 ) ) - 1.0 + ambientOcclusion );
}`,lights_fragment_begin:`
vec3 geometryPosition = - vViewPosition;
vec3 geometryNormal = normal;
vec3 geometryViewDir = ( isOrthographic ) ? vec3( 0, 0, 1 ) : normalize( vViewPosition );
vec3 geometryClearcoatNormal = vec3( 0.0 );
#ifdef USE_CLEARCOAT
	geometryClearcoatNormal = clearcoatNormal;
#endif
#ifdef USE_IRIDESCENCE
	float dotNVi = saturate( dot( normal, geometryViewDir ) );
	if ( material.iridescenceThickness == 0.0 ) {
		material.iridescence = 0.0;
	} else {
		material.iridescence = saturate( material.iridescence );
	}
	if ( material.iridescence > 0.0 ) {
		vec3 iridescenceFresnelDielectric = evalIridescence( 1.0, material.iridescenceIOR, dotNVi, material.iridescenceThickness, material.specularColor );
		vec3 iridescenceFresnelMetallic = evalIridescence( 1.0, material.iridescenceIOR, dotNVi, material.iridescenceThickness, material.diffuseColor );
		material.iridescenceFresnel = mix( iridescenceFresnelDielectric, iridescenceFresnelMetallic, material.metalness );
		material.iridescenceF0Dielectric = Schlick_to_F0( iridescenceFresnelDielectric, 1.0, dotNVi );
		material.iridescenceF0Metallic = Schlick_to_F0( iridescenceFresnelMetallic, 1.0, dotNVi );
	}
#endif
#ifdef STANDARD
	float dotNVms = saturate( dot( geometryNormal, geometryViewDir ) );
	material.dfg = texture2D( dfgLUT, vec2( material.roughness, dotNVms ) ).rg;
	#if ( NUM_SUN_LIGHTS > 0 || NUM_DIR_LIGHTS > 0 || NUM_POINT_LIGHTS > 0 || NUM_SPOT_LIGHTS > 0 )
		float EssMs = material.dfg.x + material.dfg.y;
		material.multiScatteringCompensation = 1.0 + material.specularColorBlended * ( 1.0 / EssMs - 1.0 );
	#endif
#endif
IncidentLight directLight;
#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )
	PointLight pointLight;
	#if defined( USE_SHADOWMAP ) && NUM_POINT_LIGHT_SHADOWS > 0
	PointLightShadow pointLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
		pointLight = pointLights[ i ];
		getPointLightInfo( pointLight, geometryPosition, directLight );
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_POINT_LIGHT_SHADOWS ) && ( defined( SHADOWMAP_TYPE_PCF ) || defined( SHADOWMAP_TYPE_BASIC ) )
		pointLightShadow = pointLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getPointShadow( pointShadowMap[ i ], pointLightShadow.shadowMapSize, pointLightShadow.shadowIntensity, pointLightShadow.shadowBias, pointLightShadow.shadowRadius, vPointShadowCoord[ i ], pointLightShadow.shadowCameraNear, pointLightShadow.shadowCameraFar ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_SPOT_LIGHTS > 0 ) && defined( RE_Direct )
	SpotLight spotLight;
	vec4 spotColor;
	vec3 spotLightCoord;
	bool inSpotLightMap;
	#if defined( USE_SHADOWMAP ) && NUM_SPOT_LIGHT_SHADOWS > 0
	SpotLightShadow spotLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHTS; i ++ ) {
		spotLight = spotLights[ i ];
		getSpotLightInfo( spotLight, geometryPosition, directLight );
		#if ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS )
		#define SPOT_LIGHT_MAP_INDEX UNROLLED_LOOP_INDEX
		#elif ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
		#define SPOT_LIGHT_MAP_INDEX NUM_SPOT_LIGHT_MAPS
		#else
		#define SPOT_LIGHT_MAP_INDEX ( UNROLLED_LOOP_INDEX - NUM_SPOT_LIGHT_SHADOWS + NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS )
		#endif
		#if ( SPOT_LIGHT_MAP_INDEX < NUM_SPOT_LIGHT_MAPS )
			spotLightCoord = vSpotLightCoord[ i ].xyz / vSpotLightCoord[ i ].w;
			inSpotLightMap = all( lessThan( abs( spotLightCoord * 2. - 1. ), vec3( 1.0 ) ) );
			spotColor = texture2D( spotLightMap[ SPOT_LIGHT_MAP_INDEX ], spotLightCoord.xy );
			directLight.color = inSpotLightMap ? directLight.color * spotColor.rgb : directLight.color;
		#endif
		#undef SPOT_LIGHT_MAP_INDEX
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
		spotLightShadow = spotLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( spotShadowMap[ i ], spotLightShadow.shadowMapSize, spotLightShadow.shadowIntensity, spotLightShadow.shadowBias, spotLightShadow.shadowRadius, vSpotLightCoord[ i ] ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_SUN_LIGHTS > 0 ) && defined( RE_Direct )
	SunLight sunLight;
	#if defined( USE_SHADOWMAP ) && NUM_SUN_LIGHT_SHADOWS > 0
	SunLightShadow sunLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SUN_LIGHTS; i ++ ) {
		sunLight = sunLights[ i ];
		getSunLightInfo( sunLight, directLight );
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_SUN_LIGHT_SHADOWS )
		sunLightShadow = sunLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getSunShadow( sunShadowMap[ i ], sunLightShadow, UNROLLED_LOOP_INDEX ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
	DirectionalLight directionalLight;
	#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
	DirectionalLightShadow directionalLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
		directionalLight = directionalLights[ i ];
		getDirectionalLightInfo( directionalLight, directLight );
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS )
		directionalLightShadow = directionalLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_RECT_AREA_LIGHTS > 0 ) && defined( RE_Direct_RectArea )
	RectAreaLight rectAreaLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_RECT_AREA_LIGHTS; i ++ ) {
		rectAreaLight = rectAreaLights[ i ];
		RE_Direct_RectArea( rectAreaLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if defined( RE_IndirectDiffuse )
	vec3 iblIrradiance = vec3( 0.0 );
	vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );
	#if defined( USE_LIGHT_PROBES )
		irradiance += getLightProbeIrradiance( lightProbe, geometryNormal );
	#endif
	#if ( NUM_HEMI_LIGHTS > 0 )
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_HEMI_LIGHTS; i ++ ) {
			irradiance += getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal );
		}
		#pragma unroll_loop_end
	#endif
	#if NUM_LIGHT_PROBE_GRIDS > 0
		vec3 probeWorldPos = ( ( vec4( geometryPosition, 1.0 ) - viewMatrix[ 3 ] ) * viewMatrix ).xyz;
		vec3 probeWorldNormal = transformNormalByInverseViewMatrix( geometryNormal, viewMatrix );
		int probeGrid = - 1;
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_LIGHT_PROBE_GRIDS; i ++ ) {
			if ( isInsideLightProbeGrid( probeWorldPos, probeWorldNormal, probesMin[ i ], probesMax[ i ], probesResolution[ i ] ) ) probeGrid = UNROLLED_LOOP_INDEX;
		}
		#pragma unroll_loop_end
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_LIGHT_PROBE_GRIDS; i ++ ) {
			if ( probeGrid == UNROLLED_LOOP_INDEX ) irradiance += getLightProbeGridIrradiance( probesSH[ i ], probesMin[ i ], probesMax[ i ], probesResolution[ i ], probeWorldPos, probeWorldNormal );
		}
		#pragma unroll_loop_end
	#endif
#endif
#if defined( RE_IndirectSpecular )
	vec3 radiance = vec3( 0.0 );
	vec3 clearcoatRadiance = vec3( 0.0 );
#endif`,lights_fragment_maps:`#if defined( RE_IndirectDiffuse )
	#ifdef USE_LIGHTMAP
		vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );
		vec3 lightMapIrradiance = lightMapTexel.rgb * lightMapIntensity;
		irradiance += lightMapIrradiance;
	#endif
	#if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_PMREM )
		#if defined( STANDARD ) || defined( LAMBERT ) || defined( PHONG )
			iblIrradiance += getIBLIrradiance( geometryNormal );
		#endif
	#endif
#endif
#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
	#ifdef USE_ANISOTROPY
		vec3 iblRadiance = getIBLAnisotropyRadiance( geometryViewDir, geometryNormal, material.roughness, material.anisotropyB, material.anisotropy );
	#else
		vec3 iblRadiance = getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );
	#endif
	#ifdef USE_RETROREFLECTION
		#ifdef USE_ANISOTROPY
			vec3 retroIBLRadiance = getIBLAnisotropyRetroRadiance( geometryViewDir, geometryNormal, material.roughness, material.anisotropyB, material.anisotropy );
		#else
			vec3 retroIBLRadiance = getIBLRetroRadiance( geometryViewDir, geometryNormal, material.roughness );
		#endif
		iblRadiance = mix( iblRadiance, retroIBLRadiance, saturate( material.retroreflectivity ) );
	#endif
	radiance += iblRadiance;
	#ifdef USE_CLEARCOAT
		clearcoatRadiance += getIBLRadiance( geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness );
	#endif
#endif`,lights_fragment_end:`#if defined( RE_IndirectDiffuse )
	#if defined( LAMBERT ) || defined( PHONG )
		irradiance += iblIrradiance;
	#endif
	RE_IndirectDiffuse( irradiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif
#if defined( RE_IndirectSpecular )
	RE_IndirectSpecular( radiance, iblIrradiance, clearcoatRadiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif`,lightprobes_pars_fragment:`#if NUM_LIGHT_PROBE_GRIDS > 0
uniform highp sampler3D probesSH[ NUM_LIGHT_PROBE_GRIDS ];
uniform vec3 probesMin[ NUM_LIGHT_PROBE_GRIDS ];
uniform vec3 probesMax[ NUM_LIGHT_PROBE_GRIDS ];
uniform vec3 probesResolution[ NUM_LIGHT_PROBE_GRIDS ];
bool isInsideLightProbeGrid( vec3 worldPos, vec3 worldNormal, vec3 probesMin, vec3 probesMax, vec3 probesResolution ) {
	vec3 spacing = ( probesMax - probesMin ) / probesResolution;
	vec3 samplePos = worldPos + worldNormal * spacing * 0.5;
	vec3 margin = spacing * 0.01;
	return all( greaterThanEqual( samplePos, probesMin - margin ) ) && all( lessThanEqual( samplePos, probesMax + margin ) );
}
vec3 getLightProbeGridIrradiance( highp sampler3D probesSH, vec3 probesMin, vec3 probesMax, vec3 probesResolution, vec3 worldPos, vec3 worldNormal ) {
	vec3 res = probesResolution;
	vec3 gridRange = probesMax - probesMin;
	vec3 probeSpacing = gridRange / res;
	vec3 samplePos = worldPos + worldNormal * probeSpacing * 0.5;
	vec3 uvw = clamp( ( samplePos - probesMin ) / gridRange, 0.5 / res, 1.0 - 0.5 / res );
	float nz          = res.z;
	float paddedSlices = nz + 2.0;
	float atlasDepth  = 7.0 * paddedSlices;
	float uvZBase     = uvw.z * nz + 1.0;
	vec4 s0 = texture( probesSH, vec3( uvw.xy, ( uvZBase                       ) / atlasDepth ) );
	vec4 s1 = texture( probesSH, vec3( uvw.xy, ( uvZBase +       paddedSlices   ) / atlasDepth ) );
	vec4 s2 = texture( probesSH, vec3( uvw.xy, ( uvZBase + 2.0 * paddedSlices   ) / atlasDepth ) );
	vec4 s3 = texture( probesSH, vec3( uvw.xy, ( uvZBase + 3.0 * paddedSlices   ) / atlasDepth ) );
	vec4 s4 = texture( probesSH, vec3( uvw.xy, ( uvZBase + 4.0 * paddedSlices   ) / atlasDepth ) );
	vec4 s5 = texture( probesSH, vec3( uvw.xy, ( uvZBase + 5.0 * paddedSlices   ) / atlasDepth ) );
	vec4 s6 = texture( probesSH, vec3( uvw.xy, ( uvZBase + 6.0 * paddedSlices   ) / atlasDepth ) );
	vec3 c0 = s0.xyz;
	vec3 c1 = vec3( s0.w, s1.xy );
	vec3 c2 = vec3( s1.zw, s2.x );
	vec3 c3 = s2.yzw;
	vec3 c4 = s3.xyz;
	vec3 c5 = vec3( s3.w, s4.xy );
	vec3 c6 = vec3( s4.zw, s5.x );
	vec3 c7 = s5.yzw;
	vec3 c8 = s6.xyz;
	float x = worldNormal.x, y = worldNormal.y, z = worldNormal.z;
	vec3 result = c0 * 0.886227;
	result += c1 * 2.0 * 0.511664 * y;
	result += c2 * 2.0 * 0.511664 * z;
	result += c3 * 2.0 * 0.511664 * x;
	result += c4 * 2.0 * 0.429043 * x * y;
	result += c5 * 2.0 * 0.429043 * y * z;
	result += c6 * ( 0.743125 * z * z - 0.247708 );
	result += c7 * 2.0 * 0.429043 * x * z;
	result += c8 * 0.429043 * ( x * x - y * y );
	return max( result, vec3( 0.0 ) );
}
#endif`,logdepthbuf_fragment:`#if defined( USE_LOGARITHMIC_DEPTH_BUFFER )
	gl_FragDepth = vIsPerspective == 0.0 ? gl_FragCoord.z : log2( vFragDepth ) * logDepthBufFC * 0.5;
#endif`,logdepthbuf_pars_fragment:`#if defined( USE_LOGARITHMIC_DEPTH_BUFFER )
	uniform float logDepthBufFC;
	varying float vFragDepth;
	varying float vIsPerspective;
#endif`,logdepthbuf_pars_vertex:`#ifdef USE_LOGARITHMIC_DEPTH_BUFFER
	varying float vFragDepth;
	varying float vIsPerspective;
#endif`,logdepthbuf_vertex:`#ifdef USE_LOGARITHMIC_DEPTH_BUFFER
	vFragDepth = 1.0 + gl_Position.w;
	vIsPerspective = float( isPerspectiveMatrix( projectionMatrix ) );
#endif`,map_fragment:`#ifdef USE_MAP
	vec4 sampledDiffuseColor = texture2D( map, vMapUv );
	#ifdef DECODE_VIDEO_TEXTURE
		sampledDiffuseColor = sRGBTransferEOTF( sampledDiffuseColor );
	#endif
	diffuseColor *= sampledDiffuseColor;
#endif`,map_pars_fragment:`#ifdef USE_MAP
	uniform sampler2D map;
#endif`,map_particle_fragment:`#if defined( USE_MAP ) || defined( USE_ALPHAMAP )
	#if defined( USE_POINTS_UV )
		vec2 uv = vUv;
	#else
		vec2 uv = ( uvTransform * vec3( gl_PointCoord.x, 1.0 - gl_PointCoord.y, 1 ) ).xy;
	#endif
#endif
#ifdef USE_MAP
	diffuseColor *= texture2D( map, uv );
#endif
#ifdef USE_ALPHAMAP
	diffuseColor.a *= texture2D( alphaMap, uv ).g;
#endif`,map_particle_pars_fragment:`#if defined( USE_POINTS_UV )
	varying vec2 vUv;
#else
	#if defined( USE_MAP ) || defined( USE_ALPHAMAP )
		uniform mat3 uvTransform;
	#endif
#endif
#ifdef USE_MAP
	uniform sampler2D map;
#endif
#ifdef USE_ALPHAMAP
	uniform sampler2D alphaMap;
#endif`,metalnessmap_fragment:`float metalnessFactor = metalness;
#ifdef USE_METALNESSMAP
	vec4 texelMetalness = texture2D( metalnessMap, vMetalnessMapUv );
	metalnessFactor *= texelMetalness.b;
#endif`,metalnessmap_pars_fragment:`#ifdef USE_METALNESSMAP
	uniform sampler2D metalnessMap;
#endif`,morphinstance_vertex:`#ifdef USE_INSTANCING_MORPH
	float morphTargetInfluences[ MORPHTARGETS_COUNT ];
	float morphTargetBaseInfluence = texelFetch( morphTexture, ivec2( 0, gl_InstanceID ), 0 ).r;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		morphTargetInfluences[i] =  texelFetch( morphTexture, ivec2( i + 1, gl_InstanceID ), 0 ).r;
	}
#endif`,morphcolor_vertex:`#if defined( USE_MORPHCOLORS )
	#if defined( USE_COLOR_ALPHA )
		vColor *= morphTargetBaseInfluence;
	#elif defined( USE_COLOR )
		vColor.rgb *= morphTargetBaseInfluence;
	#endif
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		#if defined( USE_COLOR_ALPHA )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor += getMorph( gl_VertexID, i, 2 ) * morphTargetInfluences[ i ];
		#elif defined( USE_COLOR )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor.rgb += getMorph( gl_VertexID, i, 2 ).rgb * morphTargetInfluences[ i ];
		#endif
	}
#endif`,morphnormal_vertex:`#ifdef USE_MORPHNORMALS
	objectNormal *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		if ( morphTargetInfluences[ i ] != 0.0 ) objectNormal += getMorph( gl_VertexID, i, 1 ).xyz * morphTargetInfluences[ i ];
	}
#endif`,morphtarget_pars_vertex:`#ifdef USE_MORPHTARGETS
	#ifndef USE_INSTANCING_MORPH
		uniform float morphTargetBaseInfluence;
		uniform float morphTargetInfluences[ MORPHTARGETS_COUNT ];
	#endif
	uniform sampler2DArray morphTargetsTexture;
	uniform ivec2 morphTargetsTextureSize;
	vec4 getMorph( const in int vertexIndex, const in int morphTargetIndex, const in int offset ) {
		int texelIndex = vertexIndex * MORPHTARGETS_TEXTURE_STRIDE + offset;
		int y = texelIndex / morphTargetsTextureSize.x;
		int x = texelIndex - y * morphTargetsTextureSize.x;
		ivec3 morphUV = ivec3( x, y, morphTargetIndex );
		return texelFetch( morphTargetsTexture, morphUV, 0 );
	}
#endif`,morphtarget_vertex:`#ifdef USE_MORPHTARGETS
	transformed *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		if ( morphTargetInfluences[ i ] != 0.0 ) transformed += getMorph( gl_VertexID, i, 0 ).xyz * morphTargetInfluences[ i ];
	}
#endif`,normal_fragment_begin:`float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;
#ifdef FLAT_SHADED
	vec3 fdx = dFdx( vViewPosition );
	vec3 fdy = dFdy( vViewPosition );
	vec3 normal = normalize( cross( fdx, fdy ) );
#else
	vec3 normal = normalize( vNormal );
	#ifdef DOUBLE_SIDED
		normal *= faceDirection;
	#endif
#endif
#if defined( USE_NORMALMAP_TANGENTSPACE ) || defined( USE_CLEARCOAT_NORMALMAP ) || defined( USE_ANISOTROPY )
	#ifdef USE_TANGENT
		mat3 tbn = mat3( normalize( vTangent ), normalize( vBitangent ), normal );
	#else
		mat3 tbn = getTangentFrame( - vViewPosition, normal,
		#if defined( USE_NORMALMAP )
			vNormalMapUv
		#elif defined( USE_CLEARCOAT_NORMALMAP )
			vClearcoatNormalMapUv
		#else
			vUv
		#endif
		);
	#endif
	#ifdef DOUBLE_SIDED
		tbn[0] *= faceDirection;
		tbn[1] *= faceDirection;
	#endif
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	#ifdef USE_TANGENT
		mat3 tbn2 = mat3( normalize( vTangent ), normalize( vBitangent ), normal );
	#else
		mat3 tbn2 = getTangentFrame( - vViewPosition, normal, vClearcoatNormalMapUv );
	#endif
	#ifdef DOUBLE_SIDED
		tbn2[0] *= faceDirection;
		tbn2[1] *= faceDirection;
	#endif
#endif
vec3 nonPerturbedNormal = normal;`,normal_fragment_maps:`#ifdef USE_NORMALMAP_OBJECTSPACE
	normal = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
	#ifdef FLIP_SIDED
		normal = - normal;
	#endif
	#ifdef DOUBLE_SIDED
		normal = normal * faceDirection;
	#endif
	normal = normalize( normalMatrix * normal );
#elif defined( USE_NORMALMAP_TANGENTSPACE )
	vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
	#if defined( USE_PACKED_NORMALMAP )
		mapN = vec3( mapN.xy, sqrt( saturate( 1.0 - dot( mapN.xy, mapN.xy ) ) ) );
	#endif
	mapN.xy *= normalScale;
	normal = normalize( tbn * mapN );
#elif defined( USE_BUMPMAP )
	normal = perturbNormalArb( - vViewPosition, normal, dHdxy_fwd(), faceDirection );
#endif`,normal_pars_fragment:`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,normal_pars_vertex:`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,normal_vertex:`#ifndef FLAT_SHADED
	vNormal = normalize( transformedNormal );
	#ifdef USE_TANGENT
		vTangent = normalize( transformedTangent );
		vBitangent = normalize( cross( vNormal, vTangent ) * tangent.w );
		#ifdef FLIP_SIDED
			vBitangent = - vBitangent;
		#endif
	#endif
#endif`,normalmap_pars_fragment:`#ifdef USE_NORMALMAP
	uniform sampler2D normalMap;
	uniform vec2 normalScale;
#endif
#ifdef USE_NORMALMAP_OBJECTSPACE
	uniform mat3 normalMatrix;
#endif
#if ! defined ( USE_TANGENT ) && ( defined ( USE_NORMALMAP_TANGENTSPACE ) || defined ( USE_CLEARCOAT_NORMALMAP ) || defined( USE_ANISOTROPY ) )
	mat3 getTangentFrame( vec3 eye_pos, vec3 surf_norm, vec2 uv ) {
		vec3 q0 = dFdx( eye_pos.xyz );
		vec3 q1 = dFdy( eye_pos.xyz );
		vec2 st0 = dFdx( uv.st );
		vec2 st1 = dFdy( uv.st );
		vec3 N = surf_norm;
		vec3 q1perp = cross( q1, N );
		vec3 q0perp = cross( N, q0 );
		vec3 T = q1perp * st0.x + q0perp * st1.x;
		vec3 B = q1perp * st0.y + q0perp * st1.y;
		float det = max( dot( T, T ), dot( B, B ) );
		float scale = ( det == 0.0 ) ? 0.0 : inversesqrt( det );
		return mat3( T * scale, B * scale, N );
	}
#endif`,clearcoat_normal_fragment_begin:`#ifdef USE_CLEARCOAT
	vec3 clearcoatNormal = nonPerturbedNormal;
#endif`,clearcoat_normal_fragment_maps:`#ifdef USE_CLEARCOAT_NORMALMAP
	vec3 clearcoatMapN = texture2D( clearcoatNormalMap, vClearcoatNormalMapUv ).xyz * 2.0 - 1.0;
	clearcoatMapN.xy *= clearcoatNormalScale;
	clearcoatNormal = normalize( tbn2 * clearcoatMapN );
#endif`,clearcoat_pars_fragment:`#ifdef USE_CLEARCOATMAP
	uniform sampler2D clearcoatMap;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	uniform sampler2D clearcoatNormalMap;
	uniform vec2 clearcoatNormalScale;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	uniform sampler2D clearcoatRoughnessMap;
#endif`,iridescence_pars_fragment:`#ifdef USE_IRIDESCENCEMAP
	uniform sampler2D iridescenceMap;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	uniform sampler2D iridescenceThicknessMap;
#endif`,opaque_fragment:`#ifdef OPAQUE
diffuseColor.a = 1.0;
#endif
#ifdef USE_TRANSMISSION
diffuseColor.a *= material.transmissionAlpha;
#endif
gl_FragColor = vec4( outgoingLight, diffuseColor.a );`,packing:`vec3 packNormalToRGB( const in vec3 normal ) {
	return normalize( normal ) * 0.5 + 0.5;
}
vec3 unpackRGBToNormal( const in vec3 rgb ) {
	return 2.0 * rgb.xyz - 1.0;
}
const float PackUpscale = 256. / 255.;const float UnpackDownscale = 255. / 256.;const float ShiftRight8 = 1. / 256.;
const float Inv255 = 1. / 255.;
const vec4 PackFactors = vec4( 1.0, 256.0, 256.0 * 256.0, 256.0 * 256.0 * 256.0 );
const vec2 UnpackFactors2 = vec2( UnpackDownscale, 1.0 / PackFactors.g );
const vec3 UnpackFactors3 = vec3( UnpackDownscale / PackFactors.rg, 1.0 / PackFactors.b );
const vec4 UnpackFactors4 = vec4( UnpackDownscale / PackFactors.rgb, 1.0 / PackFactors.a );
vec4 packDepthToRGBA( const in float v ) {
	if( v <= 0.0 )
		return vec4( 0., 0., 0., 0. );
	if( v >= 1.0 )
		return vec4( 1., 1., 1., 1. );
	float vuf;
	float af = modf( v * PackFactors.a, vuf );
	float bf = modf( vuf * ShiftRight8, vuf );
	float gf = modf( vuf * ShiftRight8, vuf );
	return vec4( vuf * Inv255, gf * PackUpscale, bf * PackUpscale, af );
}
vec3 packDepthToRGB( const in float v ) {
	if( v <= 0.0 )
		return vec3( 0., 0., 0. );
	if( v >= 1.0 )
		return vec3( 1., 1., 1. );
	float vuf;
	float bf = modf( v * PackFactors.b, vuf );
	float gf = modf( vuf * ShiftRight8, vuf );
	return vec3( vuf * Inv255, gf * PackUpscale, bf );
}
vec2 packDepthToRG( const in float v ) {
	if( v <= 0.0 )
		return vec2( 0., 0. );
	if( v >= 1.0 )
		return vec2( 1., 1. );
	float vuf;
	float gf = modf( v * 256., vuf );
	return vec2( vuf * Inv255, gf );
}
float unpackRGBAToDepth( const in vec4 v ) {
	return dot( v, UnpackFactors4 );
}
float unpackRGBToDepth( const in vec3 v ) {
	return dot( v, UnpackFactors3 );
}
float unpackRGToDepth( const in vec2 v ) {
	return v.r * UnpackFactors2.r + v.g * UnpackFactors2.g;
}
vec4 pack2HalfToRGBA( const in vec2 v ) {
	vec4 r = vec4( v.x, fract( v.x * 255.0 ), v.y, fract( v.y * 255.0 ) );
	return vec4( r.x - r.y / 255.0, r.y, r.z - r.w / 255.0, r.w );
}
vec2 unpackRGBATo2Half( const in vec4 v ) {
	return vec2( v.x + ( v.y / 255.0 ), v.z + ( v.w / 255.0 ) );
}
float viewZToOrthographicDepth( const in float viewZ, const in float near, const in float far ) {
	return ( viewZ + near ) / ( near - far );
}
float orthographicDepthToViewZ( const in float depth, const in float near, const in float far ) {
	#ifdef USE_REVERSED_DEPTH_BUFFER
	
		return depth * ( far - near ) - far;
	#else
		return depth * ( near - far ) - near;
	#endif
}
float viewZToPerspectiveDepth( const in float viewZ, const in float near, const in float far ) {
	return ( ( near + viewZ ) * far ) / ( ( far - near ) * viewZ );
}
float perspectiveDepthToViewZ( const in float depth, const in float near, const in float far ) {
	
	#ifdef USE_REVERSED_DEPTH_BUFFER
		return ( near * far ) / ( ( near - far ) * depth - near );
	#else
		return ( near * far ) / ( ( far - near ) * depth - far );
	#endif
}`,premultiplied_alpha_fragment:`#ifdef PREMULTIPLIED_ALPHA
	gl_FragColor.rgb *= gl_FragColor.a;
#endif`,project_vertex:`vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
	mvPosition = batchingMatrix * mvPosition;
#endif
#ifdef USE_INSTANCING
	mvPosition = instanceMatrix * mvPosition;
#endif
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;`,dithering_fragment:`#ifdef DITHERING
	gl_FragColor.rgb = dithering( gl_FragColor.rgb );
#endif`,dithering_pars_fragment:`#ifdef DITHERING
	vec3 dithering( vec3 color ) {
		float grid_position = rand( gl_FragCoord.xy );
		vec3 dither_shift_RGB = vec3( 0.25 / 255.0, -0.25 / 255.0, 0.25 / 255.0 );
		dither_shift_RGB = mix( 2.0 * dither_shift_RGB, -2.0 * dither_shift_RGB, grid_position );
		return color + dither_shift_RGB;
	}
#endif`,roughnessmap_fragment:`float roughnessFactor = roughness;
#ifdef USE_ROUGHNESSMAP
	vec4 texelRoughness = texture2D( roughnessMap, vRoughnessMapUv );
	roughnessFactor *= texelRoughness.g;
#endif`,roughnessmap_pars_fragment:`#ifdef USE_ROUGHNESSMAP
	uniform sampler2D roughnessMap;
#endif`,shadowmap_pars_fragment:`#if NUM_SPOT_LIGHT_COORDS > 0
	varying vec4 vSpotLightCoord[ NUM_SPOT_LIGHT_COORDS ];
#endif
#if NUM_SPOT_LIGHT_MAPS > 0
	uniform sampler2D spotLightMap[ NUM_SPOT_LIGHT_MAPS ];
#endif
#ifdef USE_SHADOWMAP
	#if NUM_SUN_LIGHT_SHADOWS > 0
		#define SUN_LIGHT_CASCADES 2
		#if defined( SHADOWMAP_TYPE_PCF )
			uniform sampler2DShadow sunShadowMap[ NUM_SUN_LIGHT_SHADOWS ];
		#else
			uniform sampler2D sunShadowMap[ NUM_SUN_LIGHT_SHADOWS ];
		#endif
		uniform mat4 sunShadowMatrix[ NUM_SUN_LIGHT_SHADOWS * SUN_LIGHT_CASCADES ];
		uniform vec4 sunShadowCascade[ NUM_SUN_LIGHT_SHADOWS * SUN_LIGHT_CASCADES ];
		varying vec4 vSunShadowWorldPosition;
		varying vec3 vSunShadowWorldNormal;
		struct SunLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform SunLightShadow sunLightShadows[ NUM_SUN_LIGHT_SHADOWS ];
	#endif
	#if NUM_DIR_LIGHT_SHADOWS > 0
		#if defined( SHADOWMAP_TYPE_PCF )
			uniform sampler2DShadow directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];
		#else
			uniform sampler2D directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];
		#endif
		varying vec4 vDirectionalShadowCoord[ NUM_DIR_LIGHT_SHADOWS ];
		struct DirectionalLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform DirectionalLightShadow directionalLightShadows[ NUM_DIR_LIGHT_SHADOWS ];
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
		#if defined( SHADOWMAP_TYPE_PCF )
			uniform sampler2DShadow spotShadowMap[ NUM_SPOT_LIGHT_SHADOWS ];
		#else
			uniform sampler2D spotShadowMap[ NUM_SPOT_LIGHT_SHADOWS ];
		#endif
		struct SpotLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform SpotLightShadow spotLightShadows[ NUM_SPOT_LIGHT_SHADOWS ];
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		#if defined( SHADOWMAP_TYPE_PCF )
			uniform samplerCubeShadow pointShadowMap[ NUM_POINT_LIGHT_SHADOWS ];
		#elif defined( SHADOWMAP_TYPE_BASIC )
			uniform samplerCube pointShadowMap[ NUM_POINT_LIGHT_SHADOWS ];
		#endif
		varying vec4 vPointShadowCoord[ NUM_POINT_LIGHT_SHADOWS ];
		struct PointLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
			float shadowCameraNear;
			float shadowCameraFar;
		};
		uniform PointLightShadow pointLightShadows[ NUM_POINT_LIGHT_SHADOWS ];
	#endif
	#if defined( SHADOWMAP_TYPE_PCF )
		float interleavedGradientNoise( vec2 position ) {
			return fract( 52.9829189 * fract( dot( position, vec2( 0.06711056, 0.00583715 ) ) ) );
		}
		vec2 vogelDiskSample( int sampleIndex, int samplesCount, float phi ) {
			const float goldenAngle = 2.399963229728653;
			float r = sqrt( ( float( sampleIndex ) + 0.5 ) / float( samplesCount ) );
			float theta = float( sampleIndex ) * goldenAngle + phi;
			return vec2( cos( theta ), sin( theta ) ) * r;
		}
	#endif
	#if defined( SHADOWMAP_TYPE_PCF )
		float getShadow( sampler2DShadow shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
			float shadow = 1.0;
			shadowCoord.xyz /= shadowCoord.w;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				shadowCoord.z -= shadowBias;
			#else
				shadowCoord.z += shadowBias;
			#endif
			bool inFrustum = shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0;
			bool frustumTest = inFrustum && shadowCoord.z <= 1.0;
			if ( frustumTest ) {
				vec2 texelSize = vec2( 1.0 ) / shadowMapSize;
				vec2 radius = shadowRadius * texelSize;
				float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;
				shadow = (
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 0, 5, phi ) * radius, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 1, 5, phi ) * radius, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 2, 5, phi ) * radius, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 3, 5, phi ) * radius, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 4, 5, phi ) * radius, shadowCoord.z ) )
				) * 0.2;
			}
			return mix( 1.0, shadow, shadowIntensity );
		}
	#elif defined( SHADOWMAP_TYPE_VSM )
		float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
			float shadow = 1.0;
			shadowCoord.xyz /= shadowCoord.w;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				shadowCoord.z -= shadowBias;
			#else
				shadowCoord.z += shadowBias;
			#endif
			bool inFrustum = shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0;
			bool frustumTest = inFrustum && shadowCoord.z <= 1.0;
			if ( frustumTest ) {
				vec2 distribution = texture2D( shadowMap, shadowCoord.xy ).rg;
				float mean = distribution.x;
				float variance = distribution.y * distribution.y;
				#ifdef USE_REVERSED_DEPTH_BUFFER
					float hard_shadow = step( mean, shadowCoord.z );
				#else
					float hard_shadow = step( shadowCoord.z, mean );
				#endif
				
				if ( hard_shadow == 1.0 ) {
					shadow = 1.0;
				} else {
					variance = max( variance, 0.0000001 );
					float d = shadowCoord.z - mean;
					float p_max = variance / ( variance + d * d );
					p_max = clamp( ( p_max - 0.3 ) / 0.65, 0.0, 1.0 );
					shadow = max( hard_shadow, p_max );
				}
			}
			return mix( 1.0, shadow, shadowIntensity );
		}
	#else
		float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
			float shadow = 1.0;
			shadowCoord.xyz /= shadowCoord.w;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				shadowCoord.z -= shadowBias;
			#else
				shadowCoord.z += shadowBias;
			#endif
			bool inFrustum = shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0;
			bool frustumTest = inFrustum && shadowCoord.z <= 1.0;
			if ( frustumTest ) {
				float depth = texture2D( shadowMap, shadowCoord.xy ).r;
				#ifdef USE_REVERSED_DEPTH_BUFFER
					shadow = step( depth, shadowCoord.z );
				#else
					shadow = step( shadowCoord.z, depth );
				#endif
			}
			return mix( 1.0, shadow, shadowIntensity );
		}
	#endif
	#if NUM_SUN_LIGHT_SHADOWS > 0
		float getSunShadow(
			#if defined( SHADOWMAP_TYPE_PCF )
				sampler2DShadow shadowMap,
			#else
				sampler2D shadowMap,
			#endif
			SunLightShadow sunLightShadow,
			int shadowIndex
		) {
			vec4 shadowWorldPosition = vec4( vSunShadowWorldPosition.xyz + vSunShadowWorldNormal * sunLightShadow.shadowNormalBias, 1.0 );
			float viewDepth = vSunShadowWorldPosition.w;
			int cascadeOffset = shadowIndex * SUN_LIGHT_CASCADES;
			float shadow = 1.0;
			for ( int i = SUN_LIGHT_CASCADES - 1; i >= 0; i -- ) {
				vec4 cascade = sunShadowCascade[ cascadeOffset + i ];
				if ( viewDepth >= cascade.x && viewDepth < cascade.y ) {
					float cascadeShadow = getShadow(
						shadowMap,
						sunLightShadow.shadowMapSize,
						sunLightShadow.shadowIntensity,
						sunLightShadow.shadowBias,
						sunLightShadow.shadowRadius,
						sunShadowMatrix[ cascadeOffset + i ] * shadowWorldPosition
					);
					shadow = mix( cascadeShadow, shadow, smoothstep( cascade.z, cascade.y, viewDepth ) );
				}
			}
			return shadow;
		}
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
	#if defined( SHADOWMAP_TYPE_PCF )
	float getPointShadow( samplerCubeShadow shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord, float shadowCameraNear, float shadowCameraFar ) {
		float shadow = 1.0;
		vec3 lightToPosition = shadowCoord.xyz;
		vec3 bd3D = normalize( lightToPosition );
		vec3 absVec = abs( lightToPosition );
		float viewSpaceZ = max( max( absVec.x, absVec.y ), absVec.z );
		if ( viewSpaceZ - shadowCameraFar <= 0.0 && viewSpaceZ - shadowCameraNear >= 0.0 ) {
			float lightDistance = length( lightToPosition );
			float depthRange = shadowCameraFar - shadowCameraNear;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				float depthA = - shadowCameraNear / depthRange - shadowBias;
				float depthB = shadowCameraNear * shadowCameraFar / ( depthRange * lightDistance );
			#else
				float depthA = shadowCameraFar / depthRange + shadowBias;
				float depthB = - shadowCameraNear * shadowCameraFar / ( depthRange * lightDistance );
			#endif
			float texelSize = shadowRadius / shadowMapSize.x;
			vec3 absDir = abs( bd3D );
			vec3 tangent = absDir.x > absDir.z ? vec3( 0.0, 1.0, 0.0 ) : vec3( 1.0, 0.0, 0.0 );
			tangent = normalize( cross( bd3D, tangent ) );
			vec3 bitangent = cross( bd3D, tangent );
			float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;
			shadow = 0.0;
			for ( int i = 0; i < 5; i ++ ) {
				vec2 offset = vogelDiskSample( i, 5, phi );
				vec3 direction = bd3D + ( tangent * offset.x + bitangent * offset.y ) * texelSize;
				vec3 absDirection = abs( direction );
				float dp = depthA + depthB / max( max( absDirection.x, absDirection.y ), absDirection.z );
				shadow += texture( shadowMap, vec4( direction, dp ) );
			}
			shadow *= 0.2;
		}
		return mix( 1.0, shadow, shadowIntensity );
	}
	#elif defined( SHADOWMAP_TYPE_BASIC )
	float getPointShadow( samplerCube shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord, float shadowCameraNear, float shadowCameraFar ) {
		float shadow = 1.0;
		vec3 lightToPosition = shadowCoord.xyz;
		vec3 absVec = abs( lightToPosition );
		float viewSpaceZ = max( max( absVec.x, absVec.y ), absVec.z );
		if ( viewSpaceZ - shadowCameraFar <= 0.0 && viewSpaceZ - shadowCameraNear >= 0.0 ) {
			float dp = ( shadowCameraFar * ( viewSpaceZ - shadowCameraNear ) ) / ( viewSpaceZ * ( shadowCameraFar - shadowCameraNear ) );
			dp += shadowBias;
			vec3 bd3D = normalize( lightToPosition );
			float depth = textureCube( shadowMap, bd3D ).r;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				depth = 1.0 - depth;
			#endif
			shadow = step( dp, depth );
		}
		return mix( 1.0, shadow, shadowIntensity );
	}
	#endif
	#endif
#endif`,shadowmap_pars_vertex:`#if NUM_SPOT_LIGHT_COORDS > 0
	uniform mat4 spotLightMatrix[ NUM_SPOT_LIGHT_COORDS ];
	varying vec4 vSpotLightCoord[ NUM_SPOT_LIGHT_COORDS ];
#endif
#ifdef USE_SHADOWMAP
	#if NUM_SUN_LIGHT_SHADOWS > 0
		varying vec4 vSunShadowWorldPosition;
		varying vec3 vSunShadowWorldNormal;
	#endif
	#if NUM_DIR_LIGHT_SHADOWS > 0
		uniform mat4 directionalShadowMatrix[ NUM_DIR_LIGHT_SHADOWS ];
		varying vec4 vDirectionalShadowCoord[ NUM_DIR_LIGHT_SHADOWS ];
		struct DirectionalLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform DirectionalLightShadow directionalLightShadows[ NUM_DIR_LIGHT_SHADOWS ];
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
		struct SpotLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform SpotLightShadow spotLightShadows[ NUM_SPOT_LIGHT_SHADOWS ];
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		uniform mat4 pointShadowMatrix[ NUM_POINT_LIGHT_SHADOWS ];
		varying vec4 vPointShadowCoord[ NUM_POINT_LIGHT_SHADOWS ];
		struct PointLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
			float shadowCameraNear;
			float shadowCameraFar;
		};
		uniform PointLightShadow pointLightShadows[ NUM_POINT_LIGHT_SHADOWS ];
	#endif
#endif`,shadowmap_vertex:`#if ( defined( USE_SHADOWMAP ) && ( NUM_DIR_LIGHT_SHADOWS > 0 || NUM_SUN_LIGHT_SHADOWS > 0 || NUM_POINT_LIGHT_SHADOWS > 0 ) ) || ( NUM_SPOT_LIGHT_COORDS > 0 )
	#ifdef HAS_NORMAL
		vec3 shadowWorldNormal = transformNormalByInverseViewMatrix( transformedNormal, viewMatrix );
	#else
		vec3 shadowWorldNormal = vec3( 0.0 );
	#endif
	vec4 shadowWorldPosition;
#endif
#if defined( USE_SHADOWMAP )
	#if NUM_SUN_LIGHT_SHADOWS > 0
		vSunShadowWorldPosition = vec4( worldPosition.xyz, - mvPosition.z );
		vSunShadowWorldNormal = shadowWorldNormal;
	#endif
	#if NUM_DIR_LIGHT_SHADOWS > 0
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
			shadowWorldPosition = worldPosition + vec4( shadowWorldNormal * directionalLightShadows[ i ].shadowNormalBias, 0 );
			vDirectionalShadowCoord[ i ] = directionalShadowMatrix[ i ] * shadowWorldPosition;
		}
		#pragma unroll_loop_end
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_POINT_LIGHT_SHADOWS; i ++ ) {
			shadowWorldPosition = worldPosition + vec4( shadowWorldNormal * pointLightShadows[ i ].shadowNormalBias, 0 );
			vPointShadowCoord[ i ] = pointShadowMatrix[ i ] * shadowWorldPosition;
		}
		#pragma unroll_loop_end
	#endif
#endif
#if NUM_SPOT_LIGHT_COORDS > 0
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHT_COORDS; i ++ ) {
		shadowWorldPosition = worldPosition;
		#if ( defined( USE_SHADOWMAP ) && UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
			shadowWorldPosition.xyz += shadowWorldNormal * spotLightShadows[ i ].shadowNormalBias;
		#endif
		vSpotLightCoord[ i ] = spotLightMatrix[ i ] * shadowWorldPosition;
	}
	#pragma unroll_loop_end
#endif`,shadowmask_pars_fragment:`float getShadowMask() {
	float shadow = 1.0;
	#ifdef USE_SHADOWMAP
	#if NUM_SUN_LIGHT_SHADOWS > 0
	SunLightShadow sunLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SUN_LIGHT_SHADOWS; i ++ ) {
		sunLight = sunLightShadows[ i ];
		shadow *= receiveShadow ? getSunShadow( sunShadowMap[ i ], sunLight, UNROLLED_LOOP_INDEX ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#if NUM_DIR_LIGHT_SHADOWS > 0
	DirectionalLightShadow directionalLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
		directionalLight = directionalLightShadows[ i ];
		shadow *= receiveShadow ? getShadow( directionalShadowMap[ i ], directionalLight.shadowMapSize, directionalLight.shadowIntensity, directionalLight.shadowBias, directionalLight.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
	SpotLightShadow spotLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHT_SHADOWS; i ++ ) {
		spotLight = spotLightShadows[ i ];
		shadow *= receiveShadow ? getShadow( spotShadowMap[ i ], spotLight.shadowMapSize, spotLight.shadowIntensity, spotLight.shadowBias, spotLight.shadowRadius, vSpotLightCoord[ i ] ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0 && ( defined( SHADOWMAP_TYPE_PCF ) || defined( SHADOWMAP_TYPE_BASIC ) )
	PointLightShadow pointLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_POINT_LIGHT_SHADOWS; i ++ ) {
		pointLight = pointLightShadows[ i ];
		shadow *= receiveShadow ? getPointShadow( pointShadowMap[ i ], pointLight.shadowMapSize, pointLight.shadowIntensity, pointLight.shadowBias, pointLight.shadowRadius, vPointShadowCoord[ i ], pointLight.shadowCameraNear, pointLight.shadowCameraFar ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#endif
	return shadow;
}`,skinbase_vertex:`#ifdef USE_SKINNING
	mat4 boneMatX = getBoneMatrix( skinIndex.x );
	mat4 boneMatY = getBoneMatrix( skinIndex.y );
	mat4 boneMatZ = getBoneMatrix( skinIndex.z );
	mat4 boneMatW = getBoneMatrix( skinIndex.w );
#endif`,skinning_pars_vertex:`#ifdef USE_SKINNING
	uniform mat4 bindMatrix;
	uniform mat4 bindMatrixInverse;
	uniform highp sampler2D boneTexture;
	mat4 getBoneMatrix( const in float i ) {
		int size = textureSize( boneTexture, 0 ).x;
		int j = int( i ) * 4;
		int x = j % size;
		int y = j / size;
		vec4 v1 = texelFetch( boneTexture, ivec2( x, y ), 0 );
		vec4 v2 = texelFetch( boneTexture, ivec2( x + 1, y ), 0 );
		vec4 v3 = texelFetch( boneTexture, ivec2( x + 2, y ), 0 );
		vec4 v4 = texelFetch( boneTexture, ivec2( x + 3, y ), 0 );
		return mat4( v1, v2, v3, v4 );
	}
#endif`,skinning_vertex:`#ifdef USE_SKINNING
	vec4 skinVertex = bindMatrix * vec4( transformed, 1.0 );
	vec4 skinned = vec4( 0.0 );
	skinned += boneMatX * skinVertex * skinWeight.x;
	skinned += boneMatY * skinVertex * skinWeight.y;
	skinned += boneMatZ * skinVertex * skinWeight.z;
	skinned += boneMatW * skinVertex * skinWeight.w;
	transformed = ( bindMatrixInverse * skinned ).xyz;
#endif`,skinnormal_vertex:`#ifdef USE_SKINNING
	mat4 skinMatrix = mat4( 0.0 );
	skinMatrix += skinWeight.x * boneMatX;
	skinMatrix += skinWeight.y * boneMatY;
	skinMatrix += skinWeight.z * boneMatZ;
	skinMatrix += skinWeight.w * boneMatW;
	skinMatrix = bindMatrixInverse * skinMatrix * bindMatrix;
	objectNormal = vec4( skinMatrix * vec4( objectNormal, 0.0 ) ).xyz;
	#ifdef USE_TANGENT
		objectTangent = vec4( skinMatrix * vec4( objectTangent, 0.0 ) ).xyz;
	#endif
#endif`,specularmap_fragment:`float specularStrength;
#ifdef USE_SPECULARMAP
	vec4 texelSpecular = texture2D( specularMap, vSpecularMapUv );
	specularStrength = texelSpecular.r;
#else
	specularStrength = 1.0;
#endif`,specularmap_pars_fragment:`#ifdef USE_SPECULARMAP
	uniform sampler2D specularMap;
#endif`,tonemapping_fragment:`#if defined( TONE_MAPPING )
	gl_FragColor.rgb = toneMapping( gl_FragColor.rgb );
#endif`,tonemapping_pars_fragment:`#ifndef saturate
#define saturate( a ) clamp( a, 0.0, 1.0 )
#endif
uniform float toneMappingExposure;
vec3 LinearToneMapping( vec3 color ) {
	return saturate( toneMappingExposure * color );
}
vec3 ReinhardToneMapping( vec3 color ) {
	color *= toneMappingExposure;
	return saturate( color / ( vec3( 1.0 ) + color ) );
}
vec3 CineonToneMapping( vec3 color ) {
	color *= toneMappingExposure;
	color = max( vec3( 0.0 ), color - 0.004 );
	return pow( ( color * ( 6.2 * color + 0.5 ) ) / ( color * ( 6.2 * color + 1.7 ) + 0.06 ), vec3( 2.2 ) );
}
vec3 RRTAndODTFit( vec3 v ) {
	vec3 a = v * ( v + 0.0245786 ) - 0.000090537;
	vec3 b = v * ( 0.983729 * v + 0.4329510 ) + 0.238081;
	return a / b;
}
vec3 ACESFilmicToneMapping( vec3 color ) {
	const mat3 ACESInputMat = mat3(
		vec3( 0.59719, 0.07600, 0.02840 ),		vec3( 0.35458, 0.90834, 0.13383 ),
		vec3( 0.04823, 0.01566, 0.83777 )
	);
	const mat3 ACESOutputMat = mat3(
		vec3(  1.60475, -0.10208, -0.00327 ),		vec3( -0.53108,  1.10813, -0.07276 ),
		vec3( -0.07367, -0.00605,  1.07602 )
	);
	color *= toneMappingExposure / 0.6;
	color = ACESInputMat * color;
	color = RRTAndODTFit( color );
	color = ACESOutputMat * color;
	return saturate( color );
}
const mat3 LINEAR_REC2020_TO_LINEAR_SRGB = mat3(
	vec3( 1.6605, - 0.1246, - 0.0182 ),
	vec3( - 0.5876, 1.1329, - 0.1006 ),
	vec3( - 0.0728, - 0.0083, 1.1187 )
);
const mat3 LINEAR_SRGB_TO_LINEAR_REC2020 = mat3(
	vec3( 0.6274, 0.0691, 0.0164 ),
	vec3( 0.3293, 0.9195, 0.0880 ),
	vec3( 0.0433, 0.0113, 0.8956 )
);
vec3 agxDefaultContrastApprox( vec3 x ) {
	vec3 x2 = x * x;
	vec3 x4 = x2 * x2;
	return + 15.5 * x4 * x2
		- 40.14 * x4 * x
		+ 31.96 * x4
		- 6.868 * x2 * x
		+ 0.4298 * x2
		+ 0.1191 * x
		- 0.00232;
}
vec3 AgXToneMapping( vec3 color ) {
	const mat3 AgXInsetMatrix = mat3(
		vec3( 0.856627153315983, 0.137318972929847, 0.11189821299995 ),
		vec3( 0.0951212405381588, 0.761241990602591, 0.0767994186031903 ),
		vec3( 0.0482516061458583, 0.101439036467562, 0.811302368396859 )
	);
	const mat3 AgXOutsetMatrix = mat3(
		vec3( 1.1271005818144368, - 0.1413297634984383, - 0.14132976349843826 ),
		vec3( - 0.11060664309660323, 1.157823702216272, - 0.11060664309660294 ),
		vec3( - 0.016493938717834573, - 0.016493938717834257, 1.2519364065950405 )
	);
	const float AgxMinEv = - 12.47393;	const float AgxMaxEv = 4.026069;
	color *= toneMappingExposure;
	color = LINEAR_SRGB_TO_LINEAR_REC2020 * color;
	color = AgXInsetMatrix * color;
	color = max( color, 1e-10 );	color = log2( color );
	color = ( color - AgxMinEv ) / ( AgxMaxEv - AgxMinEv );
	color = clamp( color, 0.0, 1.0 );
	color = agxDefaultContrastApprox( color );
	color = AgXOutsetMatrix * color;
	color = pow( max( vec3( 0.0 ), color ), vec3( 2.2 ) );
	color = LINEAR_REC2020_TO_LINEAR_SRGB * color;
	color = clamp( color, 0.0, 1.0 );
	return color;
}
vec3 NeutralToneMapping( vec3 color ) {
	const float StartCompression = 0.8 - 0.04;
	const float Desaturation = 0.15;
	color *= toneMappingExposure;
	float x = min( color.r, min( color.g, color.b ) );
	float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
	color -= offset;
	float peak = max( color.r, max( color.g, color.b ) );
	if ( peak < StartCompression ) return color;
	float d = 1. - StartCompression;
	float newPeak = 1. - d * d / ( peak + d - StartCompression );
	color *= newPeak / peak;
	float g = 1. - 1. / ( Desaturation * ( peak - newPeak ) + 1. );
	return mix( color, vec3( newPeak ), g );
}
vec3 CustomToneMapping( vec3 color ) { return color; }`,transmission_fragment:`#ifdef USE_TRANSMISSION
	material.transmission = transmission;
	material.transmissionAlpha = 1.0;
	material.thickness = thickness;
	material.attenuationDistance = attenuationDistance;
	material.attenuationColor = attenuationColor;
	#ifdef USE_TRANSMISSIONMAP
		material.transmission *= texture2D( transmissionMap, vTransmissionMapUv ).r;
	#endif
	#ifdef USE_THICKNESSMAP
		material.thickness *= texture2D( thicknessMap, vThicknessMapUv ).g;
	#endif
	vec3 pos = vWorldPosition;
	vec3 v = normalize( cameraPosition - pos );
	vec3 n = transformNormalByInverseViewMatrix( normal, viewMatrix );
	vec4 transmitted = getIBLVolumeRefraction(
		n, v, material.roughness, material.diffuseContribution, material.specularColorBlended, material.specularF90,
		pos, modelMatrix, viewMatrix, projectionMatrix, material.dispersion, material.ior, material.thickness,
		material.attenuationColor, material.attenuationDistance );
	material.transmissionAlpha = mix( material.transmissionAlpha, transmitted.a, material.transmission );
	totalDiffuse = mix( totalDiffuse, transmitted.rgb, material.transmission );
#endif`,transmission_pars_fragment:`#ifdef USE_TRANSMISSION
	uniform float transmission;
	uniform float thickness;
	uniform float attenuationDistance;
	uniform vec3 attenuationColor;
	#ifdef USE_TRANSMISSIONMAP
		uniform sampler2D transmissionMap;
	#endif
	#ifdef USE_THICKNESSMAP
		uniform sampler2D thicknessMap;
	#endif
	uniform vec2 transmissionSamplerSize;
	uniform sampler2D transmissionSamplerMap;
	uniform mat4 modelMatrix;
	uniform mat4 projectionMatrix;
	varying vec3 vWorldPosition;
	float w0( float a ) {
		return ( 1.0 / 6.0 ) * ( a * ( a * ( - a + 3.0 ) - 3.0 ) + 1.0 );
	}
	float w1( float a ) {
		return ( 1.0 / 6.0 ) * ( a *  a * ( 3.0 * a - 6.0 ) + 4.0 );
	}
	float w2( float a ){
		return ( 1.0 / 6.0 ) * ( a * ( a * ( - 3.0 * a + 3.0 ) + 3.0 ) + 1.0 );
	}
	float w3( float a ) {
		return ( 1.0 / 6.0 ) * ( a * a * a );
	}
	float g0( float a ) {
		return w0( a ) + w1( a );
	}
	float g1( float a ) {
		return w2( a ) + w3( a );
	}
	float h0( float a ) {
		return - 1.0 + w1( a ) / ( w0( a ) + w1( a ) );
	}
	float h1( float a ) {
		return 1.0 + w3( a ) / ( w2( a ) + w3( a ) );
	}
	vec4 bicubic( sampler2D tex, vec2 uv, vec4 texelSize, float lod ) {
		uv = uv * texelSize.zw + 0.5;
		vec2 iuv = floor( uv );
		vec2 fuv = fract( uv );
		float g0x = g0( fuv.x );
		float g1x = g1( fuv.x );
		float h0x = h0( fuv.x );
		float h1x = h1( fuv.x );
		float h0y = h0( fuv.y );
		float h1y = h1( fuv.y );
		vec2 p0 = ( vec2( iuv.x + h0x, iuv.y + h0y ) - 0.5 ) * texelSize.xy;
		vec2 p1 = ( vec2( iuv.x + h1x, iuv.y + h0y ) - 0.5 ) * texelSize.xy;
		vec2 p2 = ( vec2( iuv.x + h0x, iuv.y + h1y ) - 0.5 ) * texelSize.xy;
		vec2 p3 = ( vec2( iuv.x + h1x, iuv.y + h1y ) - 0.5 ) * texelSize.xy;
		return g0( fuv.y ) * ( g0x * textureLod( tex, p0, lod ) + g1x * textureLod( tex, p1, lod ) ) +
			g1( fuv.y ) * ( g0x * textureLod( tex, p2, lod ) + g1x * textureLod( tex, p3, lod ) );
	}
	vec4 textureBicubic( sampler2D sampler, vec2 uv, float lod ) {
		vec2 fLodSize = vec2( textureSize( sampler, int( lod ) ) );
		vec2 cLodSize = vec2( textureSize( sampler, int( lod + 1.0 ) ) );
		vec2 fLodSizeInv = 1.0 / fLodSize;
		vec2 cLodSizeInv = 1.0 / cLodSize;
		vec4 fSample = bicubic( sampler, uv, vec4( fLodSizeInv, fLodSize ), floor( lod ) );
		vec4 cSample = bicubic( sampler, uv, vec4( cLodSizeInv, cLodSize ), ceil( lod ) );
		return mix( fSample, cSample, fract( lod ) );
	}
	vec3 getVolumeTransmissionRay( const in vec3 n, const in vec3 v, const in float thickness, const in float ior, const in mat4 modelMatrix ) {
		vec3 refractionVector = refract( - v, normalize( n ), 1.0 / ior );
		vec3 modelScale;
		modelScale.x = length( vec3( modelMatrix[ 0 ].xyz ) );
		modelScale.y = length( vec3( modelMatrix[ 1 ].xyz ) );
		modelScale.z = length( vec3( modelMatrix[ 2 ].xyz ) );
		return normalize( refractionVector ) * thickness * modelScale;
	}
	float applyIorToRoughness( const in float roughness, const in float ior ) {
		return roughness * clamp( ior * 2.0 - 2.0, 0.0, 1.0 );
	}
	vec4 getTransmissionSample( const in vec2 fragCoord, const in float roughness, const in float ior ) {
		float lod = log2( transmissionSamplerSize.x ) * applyIorToRoughness( roughness, ior );
		return textureBicubic( transmissionSamplerMap, fragCoord.xy, lod );
	}
	vec3 volumeAttenuation( const in float transmissionDistance, const in vec3 attenuationColor, const in float attenuationDistance ) {
		if ( isinf( attenuationDistance ) ) {
			return vec3( 1.0 );
		} else {
			vec3 attenuationCoefficient = -log( attenuationColor ) / attenuationDistance;
			vec3 transmittance = exp( - attenuationCoefficient * transmissionDistance );			return transmittance;
		}
	}
	vec4 getIBLVolumeRefraction( const in vec3 n, const in vec3 v, const in float roughness, const in vec3 diffuseColor,
		const in vec3 specularColor, const in float specularF90, const in vec3 position, const in mat4 modelMatrix,
		const in mat4 viewMatrix, const in mat4 projMatrix, const in float dispersion, const in float ior, const in float thickness,
		const in vec3 attenuationColor, const in float attenuationDistance ) {
		vec4 transmittedLight;
		vec3 transmittance;
		#ifdef USE_DISPERSION
			float halfSpread = ( ior - 1.0 ) * 0.025 * dispersion;
			vec3 iors = vec3( ior - halfSpread, ior, ior + halfSpread );
			for ( int i = 0; i < 3; i ++ ) {
				vec3 transmissionRay = getVolumeTransmissionRay( n, v, thickness, iors[ i ], modelMatrix );
				vec3 refractedRayExit = position + transmissionRay;
				vec4 ndcPos = projMatrix * viewMatrix * vec4( refractedRayExit, 1.0 );
				vec2 refractionCoords = ndcPos.xy / ndcPos.w;
				refractionCoords += 1.0;
				refractionCoords /= 2.0;
				vec4 transmissionSample = getTransmissionSample( refractionCoords, roughness, iors[ i ] );
				transmittedLight[ i ] = transmissionSample[ i ];
				transmittedLight.a += transmissionSample.a;
				transmittance[ i ] = diffuseColor[ i ] * volumeAttenuation( length( transmissionRay ), attenuationColor, attenuationDistance )[ i ];
			}
			transmittedLight.a /= 3.0;
		#else
			vec3 transmissionRay = getVolumeTransmissionRay( n, v, thickness, ior, modelMatrix );
			vec3 refractedRayExit = position + transmissionRay;
			vec4 ndcPos = projMatrix * viewMatrix * vec4( refractedRayExit, 1.0 );
			vec2 refractionCoords = ndcPos.xy / ndcPos.w;
			refractionCoords += 1.0;
			refractionCoords /= 2.0;
			transmittedLight = getTransmissionSample( refractionCoords, roughness, ior );
			transmittance = diffuseColor * volumeAttenuation( length( transmissionRay ), attenuationColor, attenuationDistance );
		#endif
		vec3 attenuatedColor = transmittance * transmittedLight.rgb;
		vec3 F = EnvironmentBRDF( n, v, specularColor, specularF90, roughness );
		float transmittanceFactor = ( transmittance.r + transmittance.g + transmittance.b ) / 3.0;
		return vec4( ( 1.0 - F ) * attenuatedColor, 1.0 - ( 1.0 - transmittedLight.a ) * transmittanceFactor );
	}
#endif`,uv_pars_fragment:`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	varying vec2 vUv;
#endif
#ifdef USE_MAP
	varying vec2 vMapUv;
#endif
#ifdef USE_ALPHAMAP
	varying vec2 vAlphaMapUv;
#endif
#ifdef USE_LIGHTMAP
	varying vec2 vLightMapUv;
#endif
#ifdef USE_AOMAP
	varying vec2 vAoMapUv;
#endif
#ifdef USE_BUMPMAP
	varying vec2 vBumpMapUv;
#endif
#ifdef USE_NORMALMAP
	varying vec2 vNormalMapUv;
#endif
#ifdef USE_EMISSIVEMAP
	varying vec2 vEmissiveMapUv;
#endif
#ifdef USE_METALNESSMAP
	varying vec2 vMetalnessMapUv;
#endif
#ifdef USE_ROUGHNESSMAP
	varying vec2 vRoughnessMapUv;
#endif
#ifdef USE_DIFFUSE_ROUGHNESSMAP
	varying vec2 vDiffuseRoughnessMapUv;
#endif
#ifdef USE_ANISOTROPYMAP
	varying vec2 vAnisotropyMapUv;
#endif
#ifdef USE_CLEARCOATMAP
	varying vec2 vClearcoatMapUv;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	varying vec2 vClearcoatNormalMapUv;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	varying vec2 vClearcoatRoughnessMapUv;
#endif
#ifdef USE_IRIDESCENCEMAP
	varying vec2 vIridescenceMapUv;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	varying vec2 vIridescenceThicknessMapUv;
#endif
#ifdef USE_SHEEN_COLORMAP
	varying vec2 vSheenColorMapUv;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	varying vec2 vSheenRoughnessMapUv;
#endif
#ifdef USE_SPECULARMAP
	varying vec2 vSpecularMapUv;
#endif
#ifdef USE_SPECULAR_COLORMAP
	varying vec2 vSpecularColorMapUv;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	varying vec2 vSpecularIntensityMapUv;
#endif
#ifdef USE_TRANSMISSIONMAP
	uniform mat3 transmissionMapTransform;
	varying vec2 vTransmissionMapUv;
#endif
#ifdef USE_THICKNESSMAP
	uniform mat3 thicknessMapTransform;
	varying vec2 vThicknessMapUv;
#endif`,uv_pars_vertex:`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	varying vec2 vUv;
#endif
#ifdef USE_MAP
	uniform mat3 mapTransform;
	varying vec2 vMapUv;
#endif
#ifdef USE_ALPHAMAP
	uniform mat3 alphaMapTransform;
	varying vec2 vAlphaMapUv;
#endif
#ifdef USE_LIGHTMAP
	uniform mat3 lightMapTransform;
	varying vec2 vLightMapUv;
#endif
#ifdef USE_AOMAP
	uniform mat3 aoMapTransform;
	varying vec2 vAoMapUv;
#endif
#ifdef USE_BUMPMAP
	uniform mat3 bumpMapTransform;
	varying vec2 vBumpMapUv;
#endif
#ifdef USE_NORMALMAP
	uniform mat3 normalMapTransform;
	varying vec2 vNormalMapUv;
#endif
#ifdef USE_DISPLACEMENTMAP
	uniform mat3 displacementMapTransform;
	varying vec2 vDisplacementMapUv;
#endif
#ifdef USE_EMISSIVEMAP
	uniform mat3 emissiveMapTransform;
	varying vec2 vEmissiveMapUv;
#endif
#ifdef USE_METALNESSMAP
	uniform mat3 metalnessMapTransform;
	varying vec2 vMetalnessMapUv;
#endif
#ifdef USE_ROUGHNESSMAP
	uniform mat3 roughnessMapTransform;
	varying vec2 vRoughnessMapUv;
#endif
#ifdef USE_DIFFUSE_ROUGHNESSMAP
	uniform mat3 diffuseRoughnessMapTransform;
	varying vec2 vDiffuseRoughnessMapUv;
#endif
#ifdef USE_ANISOTROPYMAP
	uniform mat3 anisotropyMapTransform;
	varying vec2 vAnisotropyMapUv;
#endif
#ifdef USE_CLEARCOATMAP
	uniform mat3 clearcoatMapTransform;
	varying vec2 vClearcoatMapUv;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	uniform mat3 clearcoatNormalMapTransform;
	varying vec2 vClearcoatNormalMapUv;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	uniform mat3 clearcoatRoughnessMapTransform;
	varying vec2 vClearcoatRoughnessMapUv;
#endif
#ifdef USE_SHEEN_COLORMAP
	uniform mat3 sheenColorMapTransform;
	varying vec2 vSheenColorMapUv;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	uniform mat3 sheenRoughnessMapTransform;
	varying vec2 vSheenRoughnessMapUv;
#endif
#ifdef USE_IRIDESCENCEMAP
	uniform mat3 iridescenceMapTransform;
	varying vec2 vIridescenceMapUv;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	uniform mat3 iridescenceThicknessMapTransform;
	varying vec2 vIridescenceThicknessMapUv;
#endif
#ifdef USE_SPECULARMAP
	uniform mat3 specularMapTransform;
	varying vec2 vSpecularMapUv;
#endif
#ifdef USE_SPECULAR_COLORMAP
	uniform mat3 specularColorMapTransform;
	varying vec2 vSpecularColorMapUv;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	uniform mat3 specularIntensityMapTransform;
	varying vec2 vSpecularIntensityMapUv;
#endif
#ifdef USE_TRANSMISSIONMAP
	uniform mat3 transmissionMapTransform;
	varying vec2 vTransmissionMapUv;
#endif
#ifdef USE_THICKNESSMAP
	uniform mat3 thicknessMapTransform;
	varying vec2 vThicknessMapUv;
#endif`,uv_vertex:`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	vUv = vec3( uv, 1 ).xy;
#endif
#ifdef USE_MAP
	vMapUv = ( mapTransform * vec3( MAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ALPHAMAP
	vAlphaMapUv = ( alphaMapTransform * vec3( ALPHAMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_LIGHTMAP
	vLightMapUv = ( lightMapTransform * vec3( LIGHTMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_AOMAP
	vAoMapUv = ( aoMapTransform * vec3( AOMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_BUMPMAP
	vBumpMapUv = ( bumpMapTransform * vec3( BUMPMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_NORMALMAP
	vNormalMapUv = ( normalMapTransform * vec3( NORMALMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_DISPLACEMENTMAP
	vDisplacementMapUv = ( displacementMapTransform * vec3( DISPLACEMENTMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_EMISSIVEMAP
	vEmissiveMapUv = ( emissiveMapTransform * vec3( EMISSIVEMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_METALNESSMAP
	vMetalnessMapUv = ( metalnessMapTransform * vec3( METALNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ROUGHNESSMAP
	vRoughnessMapUv = ( roughnessMapTransform * vec3( ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_DIFFUSE_ROUGHNESSMAP
	vDiffuseRoughnessMapUv = ( diffuseRoughnessMapTransform * vec3( DIFFUSE_ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ANISOTROPYMAP
	vAnisotropyMapUv = ( anisotropyMapTransform * vec3( ANISOTROPYMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOATMAP
	vClearcoatMapUv = ( clearcoatMapTransform * vec3( CLEARCOATMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	vClearcoatNormalMapUv = ( clearcoatNormalMapTransform * vec3( CLEARCOAT_NORMALMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	vClearcoatRoughnessMapUv = ( clearcoatRoughnessMapTransform * vec3( CLEARCOAT_ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_IRIDESCENCEMAP
	vIridescenceMapUv = ( iridescenceMapTransform * vec3( IRIDESCENCEMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	vIridescenceThicknessMapUv = ( iridescenceThicknessMapTransform * vec3( IRIDESCENCE_THICKNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SHEEN_COLORMAP
	vSheenColorMapUv = ( sheenColorMapTransform * vec3( SHEEN_COLORMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	vSheenRoughnessMapUv = ( sheenRoughnessMapTransform * vec3( SHEEN_ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULARMAP
	vSpecularMapUv = ( specularMapTransform * vec3( SPECULARMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULAR_COLORMAP
	vSpecularColorMapUv = ( specularColorMapTransform * vec3( SPECULAR_COLORMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	vSpecularIntensityMapUv = ( specularIntensityMapTransform * vec3( SPECULAR_INTENSITYMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_TRANSMISSIONMAP
	vTransmissionMapUv = ( transmissionMapTransform * vec3( TRANSMISSIONMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_THICKNESSMAP
	vThicknessMapUv = ( thicknessMapTransform * vec3( THICKNESSMAP_UV, 1 ) ).xy;
#endif`,worldpos_vertex:`#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
	vec4 worldPosition = vec4( transformed, 1.0 );
	#ifdef USE_BATCHING
		worldPosition = batchingMatrix * worldPosition;
	#endif
	#ifdef USE_INSTANCING
		worldPosition = instanceMatrix * worldPosition;
	#endif
	worldPosition = modelMatrix * worldPosition;
#endif`,background_vert:`varying vec2 vUv;
uniform mat3 uvTransform;
void main() {
	vUv = ( uvTransform * vec3( uv, 1 ) ).xy;
	gl_Position = vec4( position.xy, 1.0, 1.0 );
}`,background_frag:`uniform sampler2D t2D;
uniform float backgroundIntensity;
varying vec2 vUv;
void main() {
	vec4 texColor = texture2D( t2D, vUv );
	#ifdef DECODE_VIDEO_TEXTURE
		texColor = vec4( mix( pow( texColor.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), texColor.rgb * 0.0773993808, vec3( lessThanEqual( texColor.rgb, vec3( 0.04045 ) ) ) ), texColor.w );
	#endif
	texColor.rgb *= backgroundIntensity;
	gl_FragColor = texColor;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,backgroundCube_vert:`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,backgroundCube_frag:`uniform float backgroundBlurriness;
uniform float backgroundIntensity;
uniform mat3 backgroundRotation;
varying vec3 vWorldDirection;
#include <envmap_common_pars_fragment>
void main() {
	#ifdef ENVMAP_TYPE_PMREM
		vec4 texColor = textureLod( envMap, backgroundRotation * vWorldDirection, roughnessToMip( backgroundBlurriness ) );
	#else
		vec4 texColor = textureCube( envMap, backgroundRotation * vWorldDirection );
	#endif
	texColor.rgb *= backgroundIntensity;
	gl_FragColor = texColor;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,cube_vert:`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,cube_frag:`uniform samplerCube tCube;
uniform float tFlip;
uniform float opacity;
varying vec3 vWorldDirection;
void main() {
	vec4 texColor = textureCube( tCube, vec3( tFlip * vWorldDirection.x, vWorldDirection.yz ) );
	gl_FragColor = texColor;
	gl_FragColor.a *= opacity;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,depth_vert:`#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
varying vec2 vHighPrecisionZW;
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <skinbase_vertex>
	#include <morphinstance_vertex>
	#ifdef USE_DISPLACEMENTMAP
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vHighPrecisionZW = gl_Position.zw;
}`,depth_frag:`#if DEPTH_PACKING == 3200
	uniform float opacity;
#endif
#include <common>
#include <packing>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
varying vec2 vHighPrecisionZW;
void main() {
	vec4 diffuseColor = vec4( 1.0 );
	#include <clipping_planes_fragment>
	#if DEPTH_PACKING == 3200
		diffuseColor.a = opacity;
	#endif
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <logdepthbuf_fragment>
	#ifdef USE_REVERSED_DEPTH_BUFFER
		float fragCoordZ = vHighPrecisionZW[ 0 ] / vHighPrecisionZW[ 1 ];
	#else
		float fragCoordZ = 0.5 * vHighPrecisionZW[ 0 ] / vHighPrecisionZW[ 1 ] + 0.5;
	#endif
	#if DEPTH_PACKING == 3200
		gl_FragColor = vec4( vec3( 1.0 - fragCoordZ ), opacity );
	#elif DEPTH_PACKING == 3201
		gl_FragColor = packDepthToRGBA( fragCoordZ );
	#elif DEPTH_PACKING == 3202
		gl_FragColor = vec4( packDepthToRGB( fragCoordZ ), 1.0 );
	#elif DEPTH_PACKING == 3203
		gl_FragColor = vec4( packDepthToRG( fragCoordZ ), 0.0, 1.0 );
	#endif
}`,distance_vert:`#define DISTANCE
varying vec3 vWorldPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <skinbase_vertex>
	#include <morphinstance_vertex>
	#ifdef USE_DISPLACEMENTMAP
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <worldpos_vertex>
	#include <clipping_planes_vertex>
	vWorldPosition = worldPosition.xyz;
}`,distance_frag:`#define DISTANCE
uniform vec3 referencePosition;
uniform float nearDistance;
uniform float farDistance;
varying vec3 vWorldPosition;
#include <common>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( 1.0 );
	#include <clipping_planes_fragment>
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	float dist = length( vWorldPosition - referencePosition );
	dist = ( dist - nearDistance ) / ( farDistance - nearDistance );
	dist = saturate( dist );
	gl_FragColor = vec4( dist, 0.0, 0.0, 1.0 );
}`,equirect_vert:`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
}`,equirect_frag:`uniform sampler2D tEquirect;
varying vec3 vWorldDirection;
#include <common>
void main() {
	vec3 direction = normalize( vWorldDirection );
	vec2 sampleUV = equirectUv( direction );
	gl_FragColor = texture2D( tEquirect, sampleUV );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,linedashed_vert:`uniform float scale;
attribute float lineDistance;
varying float vLineDistance;
#include <common>
#include <uv_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	vLineDistance = scale * lineDistance;
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
}`,linedashed_frag:`uniform vec3 diffuse;
uniform float opacity;
uniform float dashSize;
uniform float totalSize;
varying float vLineDistance;
#include <common>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	if ( mod( vLineDistance, totalSize ) > dashSize ) {
		discard;
	}
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
}`,meshbasic_vert:`#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#if defined ( USE_ENVMAP ) || defined ( USE_SKINNING )
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinbase_vertex>
		#include <skinnormal_vertex>
		#include <defaultnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <fog_vertex>
}`,meshbasic_frag:`uniform vec3 diffuse;
uniform float opacity;
#ifndef FLAT_SHADED
	varying vec3 vNormal;
#endif
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <fog_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	#ifdef USE_LIGHTMAP
		vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );
		reflectedLight.indirectDiffuse += lightMapTexel.rgb * lightMapIntensity * RECIPROCAL_PI;
	#else
		reflectedLight.indirectDiffuse += vec3( 1.0 );
	#endif
	#include <aomap_fragment>
	reflectedLight.indirectDiffuse *= diffuseColor.rgb;
	vec3 outgoingLight = reflectedLight.indirectDiffuse;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,meshlambert_vert:`#define LAMBERT
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,meshlambert_frag:`#define LAMBERT
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float opacity;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <envmap_physical_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_lambert_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_lambert_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,meshmatcap_vert:`#define MATCAP
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <color_pars_vertex>
#include <displacementmap_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
	vViewPosition = - mvPosition.xyz;
}`,meshmatcap_frag:`#define MATCAP
uniform vec3 diffuse;
uniform float opacity;
uniform sampler2D matcap;
varying vec3 vViewPosition;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <normal_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	vec3 viewDir = normalize( vViewPosition );
	vec3 x = normalize( vec3( viewDir.z, 0.0, - viewDir.x ) );
	vec3 y = cross( viewDir, x );
	vec2 uv = vec2( dot( x, normal ), dot( y, normal ) ) * 0.495 + 0.5;
	#ifdef USE_MATCAP
		vec4 matcapColor = texture2D( matcap, uv );
	#else
		vec4 matcapColor = vec4( vec3( mix( 0.2, 0.8, uv.y ) ), 1.0 );
	#endif
	vec3 outgoingLight = diffuseColor.rgb * matcapColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,meshnormal_vert:`#define NORMAL
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	varying vec3 vViewPosition;
#endif
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphinstance_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	vViewPosition = - mvPosition.xyz;
#endif
}`,meshnormal_frag:`#define NORMAL
uniform float opacity;
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	varying vec3 vViewPosition;
#endif
#include <uv_pars_fragment>
#include <normal_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( 0.0, 0.0, 0.0, opacity );
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	gl_FragColor = vec4( normalize( normal ) * 0.5 + 0.5, diffuseColor.a );
	#ifdef OPAQUE
		gl_FragColor.a = 1.0;
	#endif
}`,meshphong_vert:`#define PHONG
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphinstance_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,meshphong_frag:`#define PHONG
uniform vec3 diffuse;
uniform vec3 emissive;
uniform vec3 specular;
uniform float shininess;
uniform float opacity;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <envmap_physical_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_phong_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_phong_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + reflectedLight.directSpecular + reflectedLight.indirectSpecular + totalEmissiveRadiance;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,meshphysical_vert:`#define STANDARD
varying vec3 vViewPosition;
#ifdef USE_TRANSMISSION
	varying vec3 vWorldPosition;
#endif
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
#ifdef USE_TRANSMISSION
	vWorldPosition = worldPosition.xyz;
#endif
}`,meshphysical_frag:`#define STANDARD
#ifdef PHYSICAL
	#define IOR
	#define USE_SPECULAR
#endif
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float roughness;
uniform float metalness;
uniform float opacity;
#ifdef IOR
	uniform float ior;
#endif
#ifdef USE_SPECULAR
	uniform float specularIntensity;
	uniform vec3 specularColor;
	#ifdef USE_SPECULAR_COLORMAP
		uniform sampler2D specularColorMap;
	#endif
	#ifdef USE_SPECULAR_INTENSITYMAP
		uniform sampler2D specularIntensityMap;
	#endif
#endif
#ifdef USE_CLEARCOAT
	uniform float clearcoat;
	uniform float clearcoatRoughness;
#endif
#ifdef USE_DIFFUSE_ROUGHNESS
	uniform float diffuseRoughness;
	#ifdef USE_DIFFUSE_ROUGHNESSMAP
		uniform sampler2D diffuseRoughnessMap;
	#endif
#endif
#ifdef USE_DISPERSION
	uniform float dispersion;
#endif
#ifdef USE_RETROREFLECTION
	uniform float retroreflectivity;
#endif
#ifdef USE_IRIDESCENCE
	uniform float iridescence;
	uniform float iridescenceIOR;
	uniform float iridescenceThicknessMinimum;
	uniform float iridescenceThicknessMaximum;
#endif
#ifdef USE_SHEEN
	uniform vec3 sheenColor;
	uniform float sheenRoughness;
	#ifdef USE_SHEEN_COLORMAP
		uniform sampler2D sheenColorMap;
	#endif
	#ifdef USE_SHEEN_ROUGHNESSMAP
		uniform sampler2D sheenRoughnessMap;
	#endif
#endif
#ifdef USE_ANISOTROPY
	uniform vec2 anisotropyVector;
	#ifdef USE_ANISOTROPYMAP
		uniform sampler2D anisotropyMap;
	#endif
#endif
varying vec3 vViewPosition;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <iridescence_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_physical_pars_fragment>
#include <fog_pars_fragment>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_physical_pars_fragment>
#include <transmission_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <clearcoat_pars_fragment>
#include <iridescence_pars_fragment>
#include <roughnessmap_pars_fragment>
#include <metalnessmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <roughnessmap_fragment>
	#include <metalnessmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <clearcoat_normal_fragment_begin>
	#include <clearcoat_normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_physical_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 totalDiffuse = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
	vec3 totalSpecular = reflectedLight.directSpecular + reflectedLight.indirectSpecular;
	#include <transmission_fragment>
	vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;
	#ifdef USE_SHEEN
 
		outgoingLight = outgoingLight + sheenSpecularDirect + sheenSpecularIndirect;
 
 	#endif
	#ifdef USE_CLEARCOAT
		float dotNVcc = saturate( dot( geometryClearcoatNormal, geometryViewDir ) );
		vec3 Fcc = F_Schlick( material.clearcoatF0, material.clearcoatF90, dotNVcc );
		outgoingLight = outgoingLight * ( 1.0 - material.clearcoat * Fcc ) + ( clearcoatSpecularDirect + clearcoatSpecularIndirect ) * material.clearcoat;
	#endif
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,meshtoon_vert:`#define TOON
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,meshtoon_frag:`#define TOON
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float opacity;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <gradientmap_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_toon_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_toon_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,points_vert:`uniform float size;
uniform float scale;
#include <common>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
#ifdef USE_POINTS_UV
	varying vec2 vUv;
	uniform mat3 uvTransform;
#endif
void main() {
	#ifdef USE_POINTS_UV
		vUv = ( uvTransform * vec3( uv, 1 ) ).xy;
	#endif
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <project_vertex>
	gl_PointSize = size;
	#ifdef USE_SIZEATTENUATION
		bool isPerspective = isPerspectiveMatrix( projectionMatrix );
		if ( isPerspective ) gl_PointSize *= ( scale / - mvPosition.z );
	#endif
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <worldpos_vertex>
	#include <fog_vertex>
}`,points_frag:`uniform vec3 diffuse;
uniform float opacity;
#include <common>
#include <color_pars_fragment>
#include <map_particle_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	#include <map_particle_fragment>
	#include <color_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
}`,shadow_vert:`#include <common>
#include <batching_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <shadowmap_pars_vertex>
void main() {
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphinstance_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,shadow_frag:`uniform vec3 color;
uniform float opacity;
#include <common>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <logdepthbuf_pars_fragment>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
void main() {
	#include <logdepthbuf_fragment>
	gl_FragColor = vec4( color, opacity * ( 1.0 - getShadowMask() ) );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
}`,sprite_vert:`uniform float rotation;
uniform vec2 center;
#include <common>
#include <uv_pars_vertex>
#include <fog_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	vec4 mvPosition = modelViewMatrix[ 3 ];
	vec2 scale = vec2( length( modelMatrix[ 0 ].xyz ), length( modelMatrix[ 1 ].xyz ) );
	#ifndef USE_SIZEATTENUATION
		bool isPerspective = isPerspectiveMatrix( projectionMatrix );
		if ( isPerspective ) scale *= - mvPosition.z;
	#endif
	vec2 alignedPosition = ( position.xy - ( center - vec2( 0.5 ) ) ) * scale;
	vec2 rotatedPosition;
	rotatedPosition.x = cos( rotation ) * alignedPosition.x - sin( rotation ) * alignedPosition.y;
	rotatedPosition.y = sin( rotation ) * alignedPosition.x + cos( rotation ) * alignedPosition.y;
	mvPosition.xy += rotatedPosition;
	gl_Position = projectionMatrix * mvPosition;
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
}`,sprite_frag:`uniform vec3 diffuse;
uniform float opacity;
#include <common>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
}`},Q={common:{diffuse:{value:new q(0xffffff)},opacity:{value:1},map:{value:null},mapTransform:{value:new Re},alphaMap:{value:null},alphaMapTransform:{value:new Re},alphaTest:{value:0}},specularmap:{specularMap:{value:null},specularMapTransform:{value:new Re}},envmap:{envMap:{value:null},envMapRotation:{value:new Re},reflectivity:{value:1},ior:{value:1.5},refractionRatio:{value:.98},dfgLUT:{value:null}},aomap:{aoMap:{value:null},aoMapIntensity:{value:1},aoMapTransform:{value:new Re}},lightmap:{lightMap:{value:null},lightMapIntensity:{value:1},lightMapTransform:{value:new Re}},bumpmap:{bumpMap:{value:null},bumpMapTransform:{value:new Re},bumpScale:{value:1}},normalmap:{normalMap:{value:null},normalMapTransform:{value:new Re},normalScale:{value:new U(1,1)}},displacementmap:{displacementMap:{value:null},displacementMapTransform:{value:new Re},displacementScale:{value:1},displacementBias:{value:0}},emissivemap:{emissiveMap:{value:null},emissiveMapTransform:{value:new Re}},metalnessmap:{metalnessMap:{value:null},metalnessMapTransform:{value:new Re}},roughnessmap:{roughnessMap:{value:null},roughnessMapTransform:{value:new Re}},gradientmap:{gradientMap:{value:null}},fog:{fogDensity:{value:25e-5},fogNear:{value:1},fogFar:{value:2e3},fogColor:{value:new q(0xffffff)}},lights:{ambientLightColor:{value:[]},lightProbe:{value:[]},sunLights:{value:[],properties:{direction:{},color:{}}},sunLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},sunShadowMatrix:{value:[]},sunShadowCascade:{value:[]},directionalLights:{value:[],properties:{direction:{},color:{}}},directionalLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},directionalShadowMatrix:{value:[]},spotLights:{value:[],properties:{color:{},position:{},direction:{},distance:{},coneCos:{},penumbraCos:{},decay:{}}},spotLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},spotLightMap:{value:[]},spotLightMatrix:{value:[]},pointLights:{value:[],properties:{color:{},position:{},decay:{},distance:{}}},pointLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{},shadowCameraNear:{},shadowCameraFar:{}}},pointShadowMatrix:{value:[]},hemisphereLights:{value:[],properties:{direction:{},skyColor:{},groundColor:{}}},rectAreaLights:{value:[],properties:{color:{},position:{},width:{},height:{}}},ltc_1:{value:null},ltc_2:{value:null},probesSH:{value:[]},probesMin:{value:[]},probesMax:{value:[]},probesResolution:{value:[]}},points:{diffuse:{value:new q(0xffffff)},opacity:{value:1},size:{value:1},scale:{value:1},map:{value:null},alphaMap:{value:null},alphaMapTransform:{value:new Re},alphaTest:{value:0},uvTransform:{value:new Re}},sprite:{diffuse:{value:new q(0xffffff)},opacity:{value:1},center:{value:new U(.5,.5)},rotation:{value:0},map:{value:null},mapTransform:{value:new Re},alphaMap:{value:null},alphaMapTransform:{value:new Re},alphaTest:{value:0}}},fo={basic:{uniforms:Ni([Q.common,Q.specularmap,Q.envmap,Q.aomap,Q.lightmap,Q.fog]),vertexShader:uo.meshbasic_vert,fragmentShader:uo.meshbasic_frag},lambert:{uniforms:Ni([Q.common,Q.specularmap,Q.envmap,Q.aomap,Q.lightmap,Q.emissivemap,Q.bumpmap,Q.normalmap,Q.displacementmap,Q.fog,Q.lights,{emissive:{value:new q(0)},envMapIntensity:{value:1}}]),vertexShader:uo.meshlambert_vert,fragmentShader:uo.meshlambert_frag},phong:{uniforms:Ni([Q.common,Q.specularmap,Q.envmap,Q.aomap,Q.lightmap,Q.emissivemap,Q.bumpmap,Q.normalmap,Q.displacementmap,Q.fog,Q.lights,{emissive:{value:new q(0)},specular:{value:new q(1118481)},shininess:{value:30},envMapIntensity:{value:1}}]),vertexShader:uo.meshphong_vert,fragmentShader:uo.meshphong_frag},standard:{uniforms:Ni([Q.common,Q.envmap,Q.aomap,Q.lightmap,Q.emissivemap,Q.bumpmap,Q.normalmap,Q.displacementmap,Q.roughnessmap,Q.metalnessmap,Q.fog,Q.lights,{emissive:{value:new q(0)},roughness:{value:1},metalness:{value:0},envMapIntensity:{value:1}}]),vertexShader:uo.meshphysical_vert,fragmentShader:uo.meshphysical_frag},toon:{uniforms:Ni([Q.common,Q.aomap,Q.lightmap,Q.emissivemap,Q.bumpmap,Q.normalmap,Q.displacementmap,Q.gradientmap,Q.fog,Q.lights,{emissive:{value:new q(0)}}]),vertexShader:uo.meshtoon_vert,fragmentShader:uo.meshtoon_frag},matcap:{uniforms:Ni([Q.common,Q.bumpmap,Q.normalmap,Q.displacementmap,Q.fog,{matcap:{value:null}}]),vertexShader:uo.meshmatcap_vert,fragmentShader:uo.meshmatcap_frag},points:{uniforms:Ni([Q.points,Q.fog]),vertexShader:uo.points_vert,fragmentShader:uo.points_frag},dashed:{uniforms:Ni([Q.common,Q.fog,{scale:{value:1},dashSize:{value:1},totalSize:{value:2}}]),vertexShader:uo.linedashed_vert,fragmentShader:uo.linedashed_frag},depth:{uniforms:Ni([Q.common,Q.displacementmap]),vertexShader:uo.depth_vert,fragmentShader:uo.depth_frag},normal:{uniforms:Ni([Q.common,Q.bumpmap,Q.normalmap,Q.displacementmap,{opacity:{value:1}}]),vertexShader:uo.meshnormal_vert,fragmentShader:uo.meshnormal_frag},sprite:{uniforms:Ni([Q.sprite,Q.fog]),vertexShader:uo.sprite_vert,fragmentShader:uo.sprite_frag},background:{uniforms:{uvTransform:{value:new Re},t2D:{value:null},backgroundIntensity:{value:1}},vertexShader:uo.background_vert,fragmentShader:uo.background_frag},backgroundCube:{uniforms:{envMap:{value:null},backgroundBlurriness:{value:0},backgroundIntensity:{value:1},backgroundRotation:{value:new Re}},vertexShader:uo.backgroundCube_vert,fragmentShader:uo.backgroundCube_frag},cube:{uniforms:{tCube:{value:null},tFlip:{value:-1},opacity:{value:1}},vertexShader:uo.cube_vert,fragmentShader:uo.cube_frag},equirect:{uniforms:{tEquirect:{value:null}},vertexShader:uo.equirect_vert,fragmentShader:uo.equirect_frag},distance:{uniforms:Ni([Q.common,Q.displacementmap,{referencePosition:{value:new W},nearDistance:{value:1},farDistance:{value:1e3}}]),vertexShader:uo.distance_vert,fragmentShader:uo.distance_frag},shadow:{uniforms:Ni([Q.lights,Q.fog,{color:{value:new q(0)},opacity:{value:1}}]),vertexShader:uo.shadow_vert,fragmentShader:uo.shadow_frag}};fo.physical={uniforms:Ni([fo.standard.uniforms,{clearcoat:{value:0},clearcoatMap:{value:null},clearcoatMapTransform:{value:new Re},clearcoatNormalMap:{value:null},clearcoatNormalMapTransform:{value:new Re},clearcoatNormalScale:{value:new U(1,1)},clearcoatRoughness:{value:0},clearcoatRoughnessMap:{value:null},clearcoatRoughnessMapTransform:{value:new Re},diffuseRoughness:{value:0},diffuseRoughnessMap:{value:null},diffuseRoughnessMapTransform:{value:new Re},dispersion:{value:0},retroreflectivity:{value:0},iridescence:{value:0},iridescenceMap:{value:null},iridescenceMapTransform:{value:new Re},iridescenceIOR:{value:1.3},iridescenceThicknessMinimum:{value:100},iridescenceThicknessMaximum:{value:400},iridescenceThicknessMap:{value:null},iridescenceThicknessMapTransform:{value:new Re},sheen:{value:0},sheenColor:{value:new q(0)},sheenColorMap:{value:null},sheenColorMapTransform:{value:new Re},sheenRoughness:{value:1},sheenRoughnessMap:{value:null},sheenRoughnessMapTransform:{value:new Re},transmission:{value:0},transmissionMap:{value:null},transmissionMapTransform:{value:new Re},transmissionSamplerSize:{value:new U},transmissionSamplerMap:{value:null},thickness:{value:0},thicknessMap:{value:null},thicknessMapTransform:{value:new Re},attenuationDistance:{value:0},attenuationColor:{value:new q(0)},specularColor:{value:new q(1,1,1)},specularColorMap:{value:null},specularColorMapTransform:{value:new Re},specularIntensity:{value:1},specularIntensityMap:{value:null},specularIntensityMapTransform:{value:new Re},anisotropyVector:{value:new U},anisotropyMap:{value:null},anisotropyMapTransform:{value:new Re}}]),vertexShader:uo.meshphysical_vert,fragmentShader:uo.meshphysical_frag};var po={r:0,b:0,g:0},mo=new rt,ho=new Re;ho.set(-1,0,0,0,1,0,0,0,1);function go(e,t,n,r,i,a){let o=new q(0),s=i===!0?0:1,c,l,u=null,d=0,f=null;function p(e){let n=e.isScene===!0?e.background:null;if(n&&n.isTexture){let r=e.backgroundBlurriness>0;n=t.get(n,r)}return n}function m(t){let r=!1,i=p(t);i===null?g(o,s):i&&i.isColor&&(g(i,1),r=!0);let c=e.xr.getEnvironmentBlendMode();c===`additive`?n.buffers.color.setClear(0,0,0,1,a):c===`alpha-blend`&&n.buffers.color.setClear(0,0,0,0,a),(e.autoClear||r)&&(n.buffers.depth.setTest(!0),n.buffers.depth.setMask(!0),n.buffers.color.setMask(!0),e.clear(e.autoClearColor,e.autoClearDepth,e.autoClearStencil))}function h(t,n){let i=p(n);i&&i.isCubeTexture?(l===void 0&&(l=new Y(new X(1,1,1),new zi({name:`BackgroundCubeMaterial`,uniforms:Mi(fo.backgroundCube.uniforms),vertexShader:fo.backgroundCube.vertexShader,fragmentShader:fo.backgroundCube.fragmentShader,side:1,depthTest:!1,depthWrite:!1,fog:!1,allowOverride:!1})),l.geometry.deleteAttribute(`normal`),l.geometry.deleteAttribute(`uv`),l.onBeforeRender=function(e,t,n){this.matrixWorld.copyPosition(n.matrixWorld)},Object.defineProperty(l.material,"envMap",{get:function(){return this.uniforms.envMap.value}}),r.update(l)),l.material.uniforms.envMap.value=i,l.material.uniforms.backgroundBlurriness.value=n.backgroundBlurriness,l.material.uniforms.backgroundIntensity.value=n.backgroundIntensity,l.material.uniforms.backgroundRotation.value.setFromMatrix4(mo.makeRotationFromEuler(n.backgroundRotation)).transpose(),i.isRenderTargetTexture===!1&&l.material.uniforms.backgroundRotation.value.premultiply(ho),l.material.toneMapped=He.getTransfer(i.colorSpace)!==M,(u!==i||d!==i.version||f!==e.toneMapping)&&(l.material.needsUpdate=!0,u=i,d=i.version,f=e.toneMapping),l.layers.enableAll(),t.unshift(l,l.geometry,l.material,0,0,null)):i&&i.isTexture&&(c===void 0&&(c=new Y(new ki(2,2),new zi({name:`BackgroundMaterial`,uniforms:Mi(fo.background.uniforms),vertexShader:fo.background.vertexShader,fragmentShader:fo.background.fragmentShader,side:0,depthTest:!1,depthWrite:!1,fog:!1,allowOverride:!1})),c.geometry.deleteAttribute(`normal`),Object.defineProperty(c.material,"map",{get:function(){return this.uniforms.t2D.value}}),r.update(c)),c.material.uniforms.t2D.value=i,c.material.uniforms.backgroundIntensity.value=n.backgroundIntensity,c.material.toneMapped=He.getTransfer(i.colorSpace)!==M,i.matrixAutoUpdate===!0&&i.updateMatrix(),c.material.uniforms.uvTransform.value.copy(i.matrix),(u!==i||d!==i.version||f!==e.toneMapping)&&(c.material.needsUpdate=!0,u=i,d=i.version,f=e.toneMapping),c.layers.enableAll(),t.unshift(c,c.geometry,c.material,0,0,null))}function g(t,r){t.getRGB(po,Z(e)),n.buffers.color.setClear(po.r,po.g,po.b,r,a)}function _(){l!==void 0&&(l.geometry.dispose(),l.material.dispose(),l=void 0),c!==void 0&&(c.geometry.dispose(),c.material.dispose(),c=void 0)}return{getClearColor:function(){return o},setClearColor:function(e,t=1){o.set(e),s=t,g(o,s)},getClearAlpha:function(){return s},setClearAlpha:function(e){s=e,g(o,s)},render:m,addToRenderList:h,dispose:_}}function _o(e,t){let n=e.getParameter(e.MAX_VERTEX_ATTRIBS),r={},i=f(null),a=i,o=!1;function s(n,r,i,s,c){let u=!1,f=d(n,s,i,r);a!==f&&(a=f,l(a.object)),u=p(n,s,i,c),u&&m(n,s,i,c),c!==null&&t.update(c,e.ELEMENT_ARRAY_BUFFER),(u||o)&&(o=!1,b(n,r,i,s),c!==null&&e.bindBuffer(e.ELEMENT_ARRAY_BUFFER,t.get(c).buffer))}function c(){return e.createVertexArray()}function l(t){return e.bindVertexArray(t)}function u(t){return e.deleteVertexArray(t)}function d(e,t,n,i){let a=i.wireframe===!0,o=r[t.id];o===void 0&&(o={},r[t.id]=o);let s=e.isInstancedMesh===!0?e.id:0,l=o[s];l===void 0&&(l={},o[s]=l);let u=l[n.id];u===void 0&&(u={},l[n.id]=u);let d=u[a];return d===void 0&&(d=f(c()),u[a]=d),d}function f(e){let t=[],r=[],i=[];for(let e=0;e<n;e++)t[e]=0,r[e]=0,i[e]=0;return{geometry:null,program:null,wireframe:!1,newAttributes:t,enabledAttributes:r,attributeDivisors:i,object:e,attributes:{},index:null}}function p(e,t,n,r){let i=a.attributes,o=t.attributes,s=0,c=n.getAttributes();for(let t in c)if(c[t].location>=0){let n=i[t],r=o[t];if(r===void 0&&(t===`instanceMatrix`&&e.instanceMatrix&&(r=e.instanceMatrix),t===`instanceColor`&&e.instanceColor&&(r=e.instanceColor)),n===void 0||n.attribute!==r||r&&n.data!==r.data)return!0;s++}return a.attributesNum!==s||a.index!==r}function m(e,t,n,r){let i={},o=t.attributes,s=0,c=n.getAttributes();for(let t in c)if(c[t].location>=0){let n=o[t];n===void 0&&(t===`instanceMatrix`&&e.instanceMatrix&&(n=e.instanceMatrix),t===`instanceColor`&&e.instanceColor&&(n=e.instanceColor));let r={};r.attribute=n,n&&n.data&&(r.data=n.data),i[t]=r,s++}a.attributes=i,a.attributesNum=s,a.index=r}function h(){let e=a.newAttributes;for(let t=0,n=e.length;t<n;t++)e[t]=0}function g(e){_(e,0)}function _(t,n){let r=a.newAttributes,i=a.enabledAttributes,o=a.attributeDivisors;r[t]=1,i[t]===0&&(e.enableVertexAttribArray(t),i[t]=1),o[t]!==n&&(e.vertexAttribDivisor(t,n),o[t]=n)}function v(){let t=a.newAttributes,n=a.enabledAttributes;for(let r=0,i=n.length;r<i;r++)n[r]!==t[r]&&(e.disableVertexAttribArray(r),n[r]=0)}function y(t,n,r,i,a,o,s){s===!0?e.vertexAttribIPointer(t,n,r,a,o):e.vertexAttribPointer(t,n,r,i,a,o)}function b(n,r,i,a){h();let o=a.attributes,s=i.getAttributes(),c=r.defaultAttributeValues;for(let r in s){let i=s[r];if(i.location>=0){let s=o[r];if(s===void 0&&(r===`instanceMatrix`&&n.instanceMatrix&&(s=n.instanceMatrix),r===`instanceColor`&&n.instanceColor&&(s=n.instanceColor)),s!==void 0){let r=s.normalized,o=s.itemSize,c=t.get(s);if(c===void 0)continue;let l=c.buffer,u=c.type,d=c.bytesPerElement,f=u===e.INT||u===e.UNSIGNED_INT||s.gpuType===1013;if(s.isInterleavedBufferAttribute){let t=s.data,c=t.isInterleavedBuffer===!0?t.stride:t.itemSize,p=s.offset;if(t.isInstancedInterleavedBuffer||t.isInstancedBufferAttribute){for(let e=0;e<i.locationSize;e++)_(i.location+e,t.meshPerAttribute);n.isInstancedMesh!==!0&&a._maxInstanceCount===void 0&&(a._maxInstanceCount=t.meshPerAttribute*t.count)}else for(let e=0;e<i.locationSize;e++)g(i.location+e);e.bindBuffer(e.ARRAY_BUFFER,l);for(let e=0;e<i.locationSize;e++)y(i.location+e,o/i.locationSize,u,r,c*d,(p+o/i.locationSize*e)*d,f)}else{if(s.isInstancedBufferAttribute){for(let e=0;e<i.locationSize;e++)_(i.location+e,s.meshPerAttribute);n.isInstancedMesh!==!0&&a._maxInstanceCount===void 0&&(a._maxInstanceCount=s.meshPerAttribute*s.count)}else for(let e=0;e<i.locationSize;e++)g(i.location+e);e.bindBuffer(e.ARRAY_BUFFER,l);for(let e=0;e<i.locationSize;e++)y(i.location+e,o/i.locationSize,u,r,o*d,o/i.locationSize*e*d,f)}}else if(c!==void 0){let t=c[r];if(t!==void 0)switch(t.length){case 2:e.vertexAttrib2fv(i.location,t);break;case 3:e.vertexAttrib3fv(i.location,t);break;case 4:e.vertexAttrib4fv(i.location,t);break;default:e.vertexAttrib1fv(i.location,t)}}}}v()}function x(){T();for(let e in r){let t=r[e];for(let e in t){let n=t[e];for(let e in n){let t=n[e];for(let e in t)u(t[e].object),delete t[e];delete n[e]}}delete r[e]}}function S(e){if(r[e.id]===void 0)return;let t=r[e.id];for(let e in t){let n=t[e];for(let e in n){let t=n[e];for(let e in t)u(t[e].object),delete t[e];delete n[e]}}delete r[e.id]}function C(e){for(let t in r){let n=r[t];for(let t in n){let r=n[t];if(r[e.id]===void 0)continue;let i=r[e.id];for(let e in i)u(i[e].object),delete i[e];delete r[e.id]}}}function w(e){for(let t in r){let n=r[t],i=e.isInstancedMesh===!0?e.id:0,a=n[i];if(a!==void 0){for(let e in a){let t=a[e];for(let e in t)u(t[e].object),delete t[e];delete a[e]}delete n[i],Object.keys(n).length===0&&delete r[t]}}}function T(){E(),o=!0,a!==i&&(a=i,l(a.object))}function E(){i.geometry=null,i.program=null,i.wireframe=!1}return{setup:s,reset:T,resetDefaultState:E,dispose:x,releaseStatesOfGeometry:S,releaseStatesOfObject:w,releaseStatesOfProgram:C,initAttributes:h,enableAttribute:g,disableUnusedAttributes:v}}function vo(e,t,n){let r;this.setMode=function(e){r=e},this.render=function(t,i){e.drawArrays(r,t,i),n.update(i,r,1)},this.renderInstances=function(t,i,a){a!==0&&(e.drawArraysInstanced(r,t,i,a),n.update(i,r,a))},this.renderMultiDraw=function(e,i,a){if(a===0)return;t.get(`WEBGL_multi_draw`).multiDrawArraysWEBGL(r,e,0,i,0,a);let o=0;for(let e=0;e<a;e++)o+=i[e];n.update(o,r,1)}}function yo(e,t,n,r){let i;function a(){if(i!==void 0)return i;if(t.has(`EXT_texture_filter_anisotropic`)===!0){let n=t.get(`EXT_texture_filter_anisotropic`);i=e.getParameter(n.MAX_TEXTURE_MAX_ANISOTROPY_EXT)}else i=0;return i}function o(t){return t===1023||r.convert(t)===e.getParameter(e.IMPLEMENTATION_COLOR_READ_FORMAT)}function s(n){let i=n===1016&&(t.has(`EXT_color_buffer_half_float`)||t.has(`EXT_color_buffer_float`));return!(n!==1009&&n!==1015&&!i&&r.convert(n)!==e.getParameter(e.IMPLEMENTATION_COLOR_READ_TYPE))}function c(t){if(t===`highp`){if(e.getShaderPrecisionFormat(e.VERTEX_SHADER,e.HIGH_FLOAT).precision>0&&e.getShaderPrecisionFormat(e.FRAGMENT_SHADER,e.HIGH_FLOAT).precision>0)return`highp`;t=`mediump`}return t===`mediump`&&e.getShaderPrecisionFormat(e.VERTEX_SHADER,e.MEDIUM_FLOAT).precision>0&&e.getShaderPrecisionFormat(e.FRAGMENT_SHADER,e.MEDIUM_FLOAT).precision>0?`mediump`:`lowp`}let l=n.precision===void 0?`highp`:n.precision,u=c(l);u!==l&&(L(`WebGLRenderer:`,l,`not supported, using`,u,`instead.`),l=u);let d=n.reversedDepthBuffer===!0&&t.has(`EXT_clip_control`),f=n.logarithmicDepthBuffer===!0&&d===!1;n.reversedDepthBuffer===!0&&d===!1&&L(`WebGLRenderer: Unable to use reversed depth buffer due to missing EXT_clip_control extension. Fallback to default depth buffer.`),n.logarithmicDepthBuffer===!0&&d===!0&&L(`WebGLRenderer: Logarithmic depth buffer is ignored when reversed depth buffer is enabled.`);let p=e.getParameter(e.MAX_TEXTURE_IMAGE_UNITS),m=e.getParameter(e.MAX_VERTEX_TEXTURE_IMAGE_UNITS),h=e.getParameter(e.MAX_TEXTURE_SIZE),g=e.getParameter(e.MAX_CUBE_MAP_TEXTURE_SIZE),_=e.getParameter(e.MAX_VERTEX_ATTRIBS),v=e.getParameter(e.MAX_VERTEX_UNIFORM_VECTORS),y=e.getParameter(e.MAX_VARYING_VECTORS),b=e.getParameter(e.MAX_FRAGMENT_UNIFORM_VECTORS),x=e.getParameter(e.MAX_SAMPLES),S=e.getParameter(e.SAMPLES);return{isWebGL2:!0,getMaxAnisotropy:a,getMaxPrecision:c,textureFormatReadable:o,textureTypeReadable:s,precision:l,logarithmicDepthBuffer:f,reversedDepthBuffer:d,maxTextures:p,maxVertexTextures:m,maxTextureSize:h,maxCubemapSize:g,maxAttributes:_,maxVertexUniforms:v,maxVaryings:y,maxFragmentUniforms:b,maxSamples:x,samples:S}}function bo(e){let t=this,n=null,r=0,i=!1,a=!1,o=new Hn,s=new Re,c={value:null,needsUpdate:!1};this.uniform=c,this.numPlanes=0,this.numIntersection=0,this.init=function(e,t){let n=e.length!==0||t||r!==0||i;return i=t,r=e.length,n},this.beginShadows=function(){a=!0,u(null)},this.endShadows=function(){a=!1},this.setGlobalState=function(e,t){n=u(e,t,0)},this.setState=function(t,o,s){let d=t.clippingPlanes,f=t.clipIntersection,p=t.clipShadows,m=e.get(t);if(!i||d===null||d.length===0||a&&!p)a?u(null):l();else{let e=a?0:r,t=e*4,i=m.clippingState||null;c.value=i,i=u(d,o,t,s);for(let e=0;e!==t;++e)i[e]=n[e];m.clippingState=i,this.numIntersection=f?this.numPlanes:0,this.numPlanes+=e}};function l(){c.value!==n&&(c.value=n,c.needsUpdate=r>0),t.numPlanes=r,t.numIntersection=0}function u(e,n,r,i){let a=e===null?0:e.length,l=null;if(a!==0){if(l=c.value,i!==!0||l===null){let t=r+a*4,i=n.matrixWorldInverse;s.getNormalMatrix(i),(l===null||l.length<t)&&(l=new Float32Array(t));for(let t=0,n=r;t!==a;++t,n+=4)o.copy(e[t]).applyMatrix4(i,s),o.normal.toArray(l,n),l[n+3]=o.constant}c.value=l,c.needsUpdate=!0}return t.numPlanes=a,t.numIntersection=0,l}}var xo=class extends et{constructor(e=1,t={}){super(e,e,t),this.isWebGLCubeRenderTarget=!0;let n={width:e,height:e,depth:1},r=[n,n,n,n,n,n];this.texture=new si(r),this._setTextureOptions(t),this.texture.isRenderTargetTexture=!0}fromEquirectangularTexture(e,t){this.texture.type=t.type,this.texture.colorSpace=t.colorSpace,this.texture.generateMipmaps=t.generateMipmaps,this.texture.minFilter=t.minFilter,this.texture.magFilter=t.magFilter;let n={uniforms:{tEquirect:{value:null}},vertexShader:`

				varying vec3 vWorldDirection;

				vec3 transformDirection( in vec3 dir, in mat4 matrix ) {

					return normalize( ( matrix * vec4( dir, 0.0 ) ).xyz );

				}

				void main() {

					vWorldDirection = transformDirection( position, modelMatrix );

					#include <begin_vertex>
					#include <project_vertex>

				}
			`,fragmentShader:`

				uniform sampler2D tEquirect;

				varying vec3 vWorldDirection;

				#include <common>

				void main() {

					vec3 direction = normalize( vWorldDirection );

					vec2 sampleUV = equirectUv( direction );

					gl_FragColor = texture2D( tEquirect, sampleUV );

				}
			`},r=new X(5,5,5),a=new zi({name:`CubemapFromEquirect`,uniforms:Mi(n.uniforms),vertexShader:n.vertexShader,fragmentShader:n.fragmentShader,side:1,blending:0});a.uniforms.tEquirect.value=t;let o=new Y(r,a),s=t.minFilter;return t.minFilter===1008&&(t.minFilter=i),new Ba(1,10,this).update(e,o),t.minFilter=s,o.geometry.dispose(),o.material.dispose(),this}clear(e,t=!0,n=!0,r=!0){let i=e.getRenderTarget();for(let i=0;i<6;i++)e.setRenderTarget(this,i),e.clear(t,n,r);e.setRenderTarget(i)}},So=256,Co=3,wo=20,To=256,Eo=16,Do=3,Oo=new W,ko=new q,Ao=class e{constructor(e){this._renderer=e,this._cubeSize=0,this._sourceTarget=null,this._cubeCamera=new Ba(1,10,null),this._boxMesh=new Y(new X(5,5,5),null),this._cubemapMaterial=null,this._equirectMaterial=null,this._blurMaterial=null,this._ggxMaterial=null,this._integrationMaterial=null}fromScene(e,t=0,n=.1,r=100,i={}){let{size:a=256,position:o=Oo}=i,s=this._renderer;this._setSize(a);let c=this._allocateTarget(),l=this._getSourceTarget(!0);t>0&&(l.texture.mipmapsAutoUpdate=!1);let u=s.autoClear,d=s.autoClearColor,f=s.autoClearDepth,p=s.autoClearStencil,m=e.background;s.autoClear=!0,s.autoClearColor=!0,s.autoClearDepth=!0,s.autoClearStencil=!0,m===null&&(e.background=s.getClearColor(ko));let h=new Ba(n,r,l);return h.position.copy(o),h.update(s,e),s.autoClear=u,s.autoClearColor=d,s.autoClearDepth=f,s.autoClearStencil=p,e.background=m,t>0&&(l.texture.mipmapsAutoUpdate=!0,this._blur(c,t)),this._applyPMREM(c),c}fromEquirectangular(e,t=null){return this._fromTexture(e,t)}fromCubemap(e,t=null){return this._fromTexture(e,t)}compileCubemapShader(){this._cubemapMaterial===null&&(this._cubemapMaterial=Lo(),this._compileMaterial(this._cubemapMaterial))}compileEquirectangularShader(){this._equirectMaterial===null&&(this._equirectMaterial=Io(),this._compileMaterial(this._equirectMaterial))}dispose(){this._sourceTarget!==null&&this._sourceTarget.dispose(),this._cubemapMaterial!==null&&this._cubemapMaterial.dispose(),this._equirectMaterial!==null&&this._equirectMaterial.dispose(),this._blurMaterial!==null&&this._blurMaterial.dispose(),this._ggxMaterial!==null&&this._ggxMaterial.dispose(),this._integrationMaterial!==null&&this._integrationMaterial.dispose(),this._boxMesh.geometry.dispose()}static lodToRoughness(e,t){return t>0?1-Math.sqrt(1-e/t):0}_setSize(e){this._cubeSize=Math.max(So,Ae(e))}_fromTexture(e,t){e.mapping===301||e.mapping===302?this._setSize(e.image.length===0?So:e.image[0].width||e.image[0].image.width):this._setSize(e.image.width/4);let n=t||this._allocateTarget();return this._textureToCubemap(e),this._applyPMREM(n),n}_allocateTarget(){let e=this._cubeSize,t=jo(e,!1,!1),n=Math.log2(e)-Co;for(let r=0;r<=n;r++)t.texture.mipmaps.push({width:e>>r,height:e>>r});return t.texture.name=`PMREM`,t.texture.isPMREMTexture=!0,t}_getSourceTarget(e=!1){let t=this._cubeSize,n=this._sourceTarget;return(n===null||n.width!==t||e&&n.depthBuffer===!1)&&(n!==null&&n.dispose(),this._sourceTarget=jo(t,!0,e)),this._sourceTarget}_compileMaterial(e){this._boxMesh.material=e,this._renderer.compile(this._boxMesh,this._cubeCamera.children[0])}_renderCube(e,t,n){let r=this._boxMesh,i=this._cubeCamera;r.material=n,i.renderTarget=e,i.activeMipmapLevel=t;let a=e.width>>t;e.viewport.set(0,0,a,a),i.update(this._renderer,r),e.viewport.set(0,0,e.width,e.height)}_textureToCubemap(e){let t;e.mapping===301||e.mapping===302?(this._cubemapMaterial===null&&(this._cubemapMaterial=Lo()),t=this._cubemapMaterial,t.uniforms.flipEnvMap.value=e.isRenderTargetTexture===!1?-1:1):(this._equirectMaterial===null&&(this._equirectMaterial=Io()),t=this._equirectMaterial),t.uniforms.envMap.value=e,this._renderCube(this._getSourceTarget(),0,t)}_applyPMREM(t){this._ggxMaterial===null&&(this._ggxMaterial=No(),this._integrationMaterial=Po());let n=this._cubeSize,r=t.texture.mipmaps.length-1,i=this._ggxMaterial.uniforms;i.envMap.value=this._sourceTarget.texture;let a=this._integrationMaterial.uniforms;a.envMap.value=this._sourceTarget.texture,a.sourceLod.value=Math.log2(n/Eo);for(let o=0;o<=r;o++){let s=e.lodToRoughness(o,r);if(o>r-Do)a.roughness.value=s,this._renderCube(t,o,this._integrationMaterial);else{let e=s>0?Math.log2(n)+.5*Math.log2(6/(To*s**4))+.5:0;i.roughness.value=s,i.lodBias.value=e,this._renderCube(t,o,this._ggxMaterial)}}}_blur(e,t){this._blurMaterial===null&&(this._blurMaterial=Fo());let n=this._blurMaterial,r=n.uniforms,i=this._sourceTarget;r.sigma.value=Math.min(t,Math.PI)/Math.SQRT2,r.envMap.value=i.texture,this._renderCube(e,0,n),r.envMap.value=e.texture,this._renderCube(i,0,n)}};function jo(e,t,n){return new xo(e,{minFilter:a,generateMipmaps:t,type:u,colorSpace:A,depthBuffer:n})}function Mo(e,t,n){return new zi({name:e,uniforms:t,vertexShader:uo.cube_vert,fragmentShader:n,side:1,blending:0,depthTest:!1,depthWrite:!1})}function No(){return Mo(`PMREMGGXConvolution`,{envMap:{value:null},roughness:{value:0},lodBias:{value:0}},`

		#define GGX_SAMPLES ${To}u

		varying vec3 vWorldDirection;

		uniform samplerCube envMap;
		uniform float roughness;
		uniform float lodBias;

		#include <common>

		// Van der Corput radical inverse
		float radicalInverse_VdC( uint bits ) {

			bits = ( bits << 16u ) | ( bits >> 16u );
			bits = ( ( bits & 0x55555555u ) << 1u ) | ( ( bits & 0xAAAAAAAAu ) >> 1u );
			bits = ( ( bits & 0x33333333u ) << 2u ) | ( ( bits & 0xCCCCCCCCu ) >> 2u );
			bits = ( ( bits & 0x0F0F0F0Fu ) << 4u ) | ( ( bits & 0xF0F0F0F0u ) >> 4u );
			bits = ( ( bits & 0x00FF00FFu ) << 8u ) | ( ( bits & 0xFF00FF00u ) >> 8u );
			return float( bits ) * 2.3283064365386963e-10; // / 0x100000000

		}

		// Hammersley sequence
		vec2 hammersley( uint i, uint N ) {

			return vec2( float( i ) / float( N ), radicalInverse_VdC( i ) );

		}

		void main() {

			vec3 N = normalize( vWorldDirection );

			// For very low roughness, just sample the environment directly
			if ( roughness < 0.001 ) {

				gl_FragColor = vec4( textureLod( envMap, N, 0.0 ).rgb, 1.0 );
				return;

			}

			float alpha = roughness * roughness;
			float alpha2 = alpha * alpha;

			// Tangent space basis for VNDF sampling
			vec3 up = abs( N.z ) < 0.999 ? vec3( 0.0, 0.0, 1.0 ) : vec3( 1.0, 0.0, 0.0 );
			vec3 tangent = normalize( cross( up, N ) );
			vec3 bitangent = cross( N, tangent );

			vec3 prefilteredColor = vec3( 0.0 );
			float totalWeight = 0.0;

			for ( uint i = 0u; i < GGX_SAMPLES; i ++ ) {

				vec2 Xi = hammersley( i, GGX_SAMPLES );

				// With V = N, sample the reflected direction directly.
				float invQ = 1.0 / ( 1.0 - Xi.x + alpha2 * Xi.x );
				float NdotL = ( 1.0 - Xi.x - alpha2 * Xi.x ) * invQ;

				if ( NdotL > 0.0 ) {

					float phi = 2.0 * PI * Xi.y;
					float sinTheta = 2.0 * alpha * sqrt( Xi.x * ( 1.0 - Xi.x ) ) * invQ;
					vec3 L = N * NdotL + ( tangent * cos( phi ) + bitangent * sin( phi ) ) * sinTheta;

					// Match the source mip to the sample's solid angle. The terms
					// independent of the sample are precomputed in lodBias.
					float d = alpha2 * invQ;
					float lod = max( log2( d ) + lodBias, 0.0 );

					// Weight by NdotL for the split-sum approximation
					prefilteredColor += textureLod( envMap, L, lod ).rgb * NdotL;
					totalWeight += NdotL;

				}

			}

			gl_FragColor = vec4( prefilteredColor / totalWeight, 1.0 );

		}
	`)}function Po(){return Mo(`PMREMGGXIntegration`,{envMap:{value:null},roughness:{value:0},sourceLod:{value:0},sourceSize:{value:Eo}},`

		varying vec3 vWorldDirection;

		uniform samplerCube envMap;
		uniform float roughness;
		uniform float sourceLod;
		uniform int sourceSize;

		void main() {

			vec3 N = normalize( vWorldDirection );

			float alpha = roughness * roughness;
			float alpha2 = alpha * alpha;

			float texelSize = 2.0 / float( sourceSize );

			vec3 prefilteredColor = vec3( 0.0 );
			float totalWeight = 0.0;

			// Pair opposite texels: only the one in N's hemisphere contributes.
			for ( int face = 0; face < 3; face ++ ) {

				for ( int y = 0; y < sourceSize; y ++ ) {

					for ( int x = 0; x < sourceSize; x ++ ) {

						vec2 uv = ( vec2( x, y ) + 0.5 ) * texelSize - 1.0;
						vec3 texelDirection = face == 0 ? vec3( 1.0, uv ) : ( face == 1 ? vec3( uv.x, 1.0, uv.y ) : vec3( uv, 1.0 ) );

						float invDistance = inversesqrt( 1.0 + dot( uv, uv ) );
						float NdotL = dot( N, texelDirection );
						texelDirection *= NdotL < 0.0 ? - 1.0 : 1.0;
						NdotL = abs( NdotL ) * invDistance;

						// With V = N, NdotH squared is ( 1 + NdotL ) / 2. Common factors
						// in the GGX distribution and texel solid angle cancel when normalized.
						float d = 1.0 + alpha2 + ( alpha2 - 1.0 ) * NdotL;
						float weight = NdotL * invDistance * invDistance * invDistance / ( d * d );

						prefilteredColor += textureLod( envMap, texelDirection, sourceLod ).rgb * weight;
						totalWeight += weight;

					}

				}

			}

			gl_FragColor = vec4( prefilteredColor / totalWeight, 1.0 );

		}
	`)}function Fo(){return Mo(`PMREMSphericalGaussianBlur`,{envMap:{value:null},sigma:{value:0}},`

		#define SAMPLES ${wo}
		#define GOLDEN_ANGLE 2.39996322973

		varying vec3 vWorldDirection;

		uniform samplerCube envMap;
		uniform float sigma;

		#include <common>

		void main() {

			vec3 outputDirection = normalize( vWorldDirection );

			vec3 up = abs( outputDirection.z ) < 0.999 ? vec3( 0.0, 0.0, 1.0 ) : vec3( 1.0, 0.0, 0.0 );
			vec3 tangent = normalize( cross( up, outputDirection ) );
			vec3 bitangent = cross( outputDirection, tangent );

			// Truncate the kernel at three standard deviations or at the antipode.
			float thetaMax = min( 3.0 * sigma, PI );
			float truncation = 1.0 - exp( - 0.5 * thetaMax * thetaMax / ( sigma * sigma ) );

			vec3 accumColor = vec3( 0.0 );
			float accumWeight = 0.0;

			for ( int i = 0; i < SAMPLES; i ++ ) {

				// Stratified inverse-CDF sampling of the Gaussian, placed on a golden-angle spiral.
				float stratum = ( float( i ) + 0.5 ) / float( SAMPLES );
				float theta = sigma * sqrt( - 2.0 * log( 1.0 - stratum * truncation ) );
				float phi = float( i ) * GOLDEN_ANGLE;

				vec3 offset = cos( phi ) * tangent + sin( phi ) * bitangent;
				vec3 sampleDirection = cos( theta ) * outputDirection + sin( theta ) * offset;

				// Correct the planar sample density to solid angle.
				float weight = sin( theta ) / theta;

				accumColor += weight * textureLod( envMap, sampleDirection, 0.0 ).rgb;
				accumWeight += weight;

			}

			gl_FragColor = vec4( accumColor / accumWeight, 1.0 );

		}
	`)}function Io(){return Mo(`PMREMEquirectangularToCubemap`,{envMap:{value:null}},`

		varying vec3 vWorldDirection;

		uniform sampler2D envMap;

		#include <common>

		void main() {

			// Average four subpixel samples to preserve small, bright features.
			vec3 direction = normalize( vWorldDirection );
			vec3 dx = dFdx( direction ) * 0.25;
			vec3 dy = dFdy( direction ) * 0.25;

			vec3 color = textureLod( envMap, equirectUv( normalize( direction - dx - dy ) ), 0.0 ).rgb;
			color += textureLod( envMap, equirectUv( normalize( direction + dx - dy ) ), 0.0 ).rgb;
			color += textureLod( envMap, equirectUv( normalize( direction - dx + dy ) ), 0.0 ).rgb;
			color += textureLod( envMap, equirectUv( normalize( direction + dx + dy ) ), 0.0 ).rgb;
			gl_FragColor = vec4( color * 0.25, 1.0 );

		}
	`)}function Lo(){return Mo(`PMREMCubemapToCubemap`,{envMap:{value:null},flipEnvMap:{value:-1}},`

		varying vec3 vWorldDirection;

		uniform samplerCube envMap;
		uniform float flipEnvMap;

		void main() {

			gl_FragColor = vec4( textureCube( envMap, vec3( flipEnvMap * vWorldDirection.x, vWorldDirection.yz ) ).rgb, 1.0 );

		}
	`)}function Ro(e){let t=new WeakMap,n=new WeakMap,r=null;function i(e,t=!1){return e==null?null:t?o(e):a(e)}function a(n){if(n&&n.isTexture){let r=n.mapping;if(r===303||r===304){if(t.has(n))return s(t.get(n).texture,n.mapping);{let r=n.image;if(r&&r.height>0){let i=new xo(r.height);return i.fromEquirectangularTexture(e,n),t.set(n,i),n.addEventListener(`dispose`,l),s(i.texture,n.mapping)}return null}}}return n}function o(t){if(t&&t.isTexture&&t.isPMREMTexture!==!0){let i=t.mapping,a=i===303||i===304,o=i===301||i===302;if(a||o){let i=n.get(t),s=i===void 0?0:i.texture.pmremVersion;if(t.isRenderTargetTexture&&t.pmremVersion!==s)return r===null&&(r=new Ao(e)),i=a?r.fromEquirectangular(t,i):r.fromCubemap(t,i),i.texture.pmremVersion=t.pmremVersion,n.set(t,i),i.texture;if(i!==void 0)return i.texture;{let s=t.image;return a&&s&&s.height>0||o&&s&&c(s)?(r===null&&(r=new Ao(e)),i=a?r.fromEquirectangular(t):r.fromCubemap(t),i.texture.pmremVersion=t.pmremVersion,n.set(t,i),t.addEventListener(`dispose`,u),i.texture):null}}}return t}function s(e,t){return t===303?e.mapping=301:t===304&&(e.mapping=302),e}function c(e){let t=0;for(let n=0;n<6;n++)e[n]!==void 0&&t++;return t===6}function l(e){let n=e.target;n.removeEventListener(`dispose`,l);let r=t.get(n);r!==void 0&&(t.delete(n),r.dispose())}function u(e){let t=e.target;t.removeEventListener(`dispose`,u);let r=n.get(t);r!==void 0&&(n.delete(t),r.dispose())}function d(){t=new WeakMap,n=new WeakMap,r!==null&&(r.dispose(),r=null)}return{get:i,dispose:d}}function zo(e){let t={};function n(n){if(t[n]!==void 0)return t[n];let r=e.getExtension(n);return t[n]=r,r}return{has:function(e){return n(e)!==null},init:function(){n(`EXT_color_buffer_float`),n(`WEBGL_clip_cull_distance`),n(`OES_texture_float_linear`),n(`EXT_color_buffer_half_float`),n(`WEBGL_multisampled_render_to_texture`),n(`WEBGL_render_shared_exponent`)},get:function(e){let t=n(e);return t===null&&z(`WebGLRenderer: `+e+` extension not supported.`),t}}}function Bo(e,t,n,r){let i={},a=new WeakMap,o=new FinalizationRegistry(e=>delete i[e]);function s(e){c(e.target)}function c(e){e.index!==null&&t.remove(e.index);for(let n in e.attributes)t.remove(e.attributes[n]);e.removeEventListener(`dispose`,s),delete i[e.id],o.unregister(e);let c=a.get(e);c&&(t.remove(c),a.delete(e)),r.releaseStatesOfGeometry(e),e.isInstancedBufferGeometry===!0&&delete e._maxInstanceCount,n.memory.geometries--}function l(e,t){return i[t.id]===void 0&&(t.addEventListener(`dispose`,s),i[t.id]=new WeakRef(t),o.register(t,t.id,t),n.memory.geometries++),t}function u(n){let r=n.attributes;for(let n in r)t.update(r[n],e.ARRAY_BUFFER)}function d(e){let n=e.index,r=e.attributes.position,i=0;if(r===void 0)return;let o=n===null?r.array.length/3-1:n.array.length,s=new(r.count>=65535?xn:bn)(Math.ceil(o/3)*6,1),c=s.array;if(n!==null){let e=n.array;i=n.version;for(let t=0,n=0;t<o;t+=3){let r=e[t+0],i=e[t+1],a=e[t+2];c[n++]=r,c[n++]=i,c[n++]=i,c[n++]=a,c[n++]=a,c[n++]=r}}else{i=r.version;for(let e=0,t=0;e<o;e+=3){let n=e+0,r=e+1,i=e+2;c[t++]=n,c[t++]=r,c[t++]=r,c[t++]=i,c[t++]=i,c[t++]=n}}s.version=i;let l=a.get(e);l&&t.remove(l),a.set(e,s)}function f(e){let t=a.get(e);if(t){let n=e.index;n!==null&&t.version<n.version&&d(e)}else d(e);return a.get(e)}function p(){for(let e in i){let t=i[e].deref();t!==void 0&&c(t)}}return{get:l,update:u,getWireframeAttribute:f,dispose:p}}function Vo(e,t,n){let r,i,a;this.setMode=function(e){r=e},this.setIndex=function(e){i=e.type,a=e.bytesPerElement},this.render=function(t,o){e.drawElements(r,o,i,t*a),n.update(o,r,1)},this.renderInstances=function(t,o,s){s!==0&&(e.drawElementsInstanced(r,o,i,t*a,s),n.update(o,r,s))},this.renderMultiDraw=function(e,a,o){if(o===0)return;t.get(`WEBGL_multi_draw`).multiDrawElementsWEBGL(r,a,0,i,e,0,o);let s=0;for(let e=0;e<o;e++)s+=a[e];n.update(s,r,1)}}function Ho(e){let t={geometries:0,textures:0},n={frame:0,calls:0,triangles:0,points:0,lines:0};function r(t,r,i){switch(n.calls++,r){case e.TRIANGLES:n.triangles+=t/3*i;break;case e.LINES:n.lines+=t/2*i;break;case e.LINE_STRIP:n.lines+=i*(t-1);break;case e.LINE_LOOP:n.lines+=i*t;break;case e.POINTS:n.points+=i*t;break;default:R(`WebGLInfo: Unknown draw mode:`,r)}}function i(){n.calls=0,n.triangles=0,n.points=0,n.lines=0}return{memory:t,render:n,programs:null,autoReset:!0,reset:i,update:r}}function Uo(e,t,n){let r=new WeakMap,i=new Qe;function a(a,o,s){let c=a.morphTargetInfluences,u=o.morphAttributes.position||o.morphAttributes.normal||o.morphAttributes.color,d=u===void 0?0:u.length,f=r.get(o);if(f===void 0||f.count!==d){f!==void 0&&f.texture.dispose();let e=o.morphAttributes.position!==void 0,n=o.morphAttributes.normal!==void 0,a=o.morphAttributes.color!==void 0,s=o.morphAttributes.position||[],c=o.morphAttributes.normal||[],u=o.morphAttributes.color||[],p=0;e===!0&&(p=1),n===!0&&(p=2),a===!0&&(p=3);let m=o.attributes.position.count*p,h=1;m>t.maxTextureSize&&(h=Math.ceil(m/t.maxTextureSize),m=t.maxTextureSize);let g=new Float32Array(m*h*4*d),_=new tt(g,m,h,d);_.type=l,_.needsUpdate=!0;let v=p*4;for(let t=0;t<d;t++){let r=s[t],o=c[t],l=u[t],d=m*h*4*t;for(let t=0;t<r.count;t++){let s=t*v;e===!0&&(i.fromBufferAttribute(r,t),g[d+s+0]=i.x,g[d+s+1]=i.y,g[d+s+2]=i.z,g[d+s+3]=0),n===!0&&(i.fromBufferAttribute(o,t),g[d+s+4]=i.x,g[d+s+5]=i.y,g[d+s+6]=i.z,g[d+s+7]=0),a===!0&&(i.fromBufferAttribute(l,t),g[d+s+8]=i.x,g[d+s+9]=i.y,g[d+s+10]=i.z,g[d+s+11]=l.itemSize===4?i.w:1)}}f={count:d,texture:_,size:new U(m,h)},r.set(o,f);function y(){_.dispose(),r.delete(o),o.removeEventListener(`dispose`,y)}o.addEventListener(`dispose`,y)}if(a.isInstancedMesh===!0&&a.morphTexture!==null)s.getUniforms().setValue(e,`morphTexture`,a.morphTexture,n);else{let t=0;for(let e=0;e<c.length;e++)t+=c[e];let n=o.morphTargetsRelative?1:1-t;s.getUniforms().setValue(e,`morphTargetBaseInfluence`,n),s.getUniforms().setValue(e,`morphTargetInfluences`,c)}s.getUniforms().setValue(e,`morphTargetsTexture`,f.texture,n),s.getUniforms().setValue(e,`morphTargetsTextureSize`,f.size)}return{update:a}}function Wo(e,t,n,r,i){let a=new WeakMap;function o(r){let o=i.render.frame,s=r.geometry,l=t.get(r,s);if(a.get(l)!==o&&(t.update(l),a.set(l,o)),r.isInstancedMesh&&(r.hasEventListener(`dispose`,c)===!1&&r.addEventListener(`dispose`,c),a.get(r)!==o&&(n.update(r.instanceMatrix,e.ARRAY_BUFFER),r.instanceColor!==null&&n.update(r.instanceColor,e.ARRAY_BUFFER),a.set(r,o))),r.isSkinnedMesh){let e=r.skeleton;a.get(e)!==o&&(e.update(),a.set(e,o))}return l}function s(){a=new WeakMap}function c(e){let t=e.target;t.removeEventListener(`dispose`,c),r.releaseStatesOfObject(t),n.remove(t.instanceMatrix),t.instanceColor!==null&&n.remove(t.instanceColor)}return{update:o,dispose:s}}var Go={1:`LINEAR_TONE_MAPPING`,2:`REINHARD_TONE_MAPPING`,3:`CINEON_TONE_MAPPING`,4:`ACES_FILMIC_TONE_MAPPING`,6:`AGX_TONE_MAPPING`,7:`NEUTRAL_TONE_MAPPING`,5:`CUSTOM_TONE_MAPPING`};function Ko(e,t,n,r,i,a){let o=new et(t,n,{type:e,depthBuffer:i,stencilBuffer:a,samples:r?4:0,storeMultisampledDepthBuffer:!1,storeMultisampledStencilBuffer:!1,resolveDepthBuffer:!1,resolveStencilBuffer:!1}),s=null,c=null,l=null,d=new Pn;d.setAttribute(`position`,new Sn([-1,3,0,-1,-1,0,3,-1,0],3)),d.setAttribute(`uv`,new Sn([0,2,0,0,2,0],2));let f=new Bi({uniforms:{tDiffuse:{value:null}},vertexShader:`
			precision highp float;

			uniform mat4 modelViewMatrix;
			uniform mat4 projectionMatrix;

			attribute vec3 position;
			attribute vec2 uv;

			varying vec2 vUv;

			void main() {
				vUv = uv;
				gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
			}`,fragmentShader:`
			precision highp float;

			uniform sampler2D tDiffuse;

			varying vec2 vUv;

			#include <tonemapping_pars_fragment>
			#include <colorspace_pars_fragment>

			void main() {
				gl_FragColor = texture2D( tDiffuse, vUv );

				#ifdef LINEAR_TONE_MAPPING
					gl_FragColor.rgb = LinearToneMapping( gl_FragColor.rgb );
				#elif defined( REINHARD_TONE_MAPPING )
					gl_FragColor.rgb = ReinhardToneMapping( gl_FragColor.rgb );
				#elif defined( CINEON_TONE_MAPPING )
					gl_FragColor.rgb = CineonToneMapping( gl_FragColor.rgb );
				#elif defined( ACES_FILMIC_TONE_MAPPING )
					gl_FragColor.rgb = ACESFilmicToneMapping( gl_FragColor.rgb );
				#elif defined( AGX_TONE_MAPPING )
					gl_FragColor.rgb = AgXToneMapping( gl_FragColor.rgb );
				#elif defined( NEUTRAL_TONE_MAPPING )
					gl_FragColor.rgb = NeutralToneMapping( gl_FragColor.rgb );
				#elif defined( CUSTOM_TONE_MAPPING )
					gl_FragColor.rgb = CustomToneMapping( gl_FragColor.rgb );
				#endif

				#ifdef SRGB_TRANSFER
					gl_FragColor = sRGBTransferOETF( gl_FragColor );
				#endif
			}`,depthTest:!1,depthWrite:!1}),m=new Y(d,f),h=new Pa(-1,1,1,-1,0,1),_=null,v=null,y=!1,b,x=null,S=[],C=!1;this.setSize=function(e,t){o.setSize(e,t),s!==null&&s.setSize(e,t),c!==null&&c.setSize(e,t);for(let n=0;n<S.length;n++){let r=S[n];r.setSize&&r.setSize(e,t)}},this.setEffects=function(e){S=e,C=S.length>0&&S[0].isRenderPass===!0;let t=o.width,n=o.height;S.length>0&&s===null&&(s=new et(t,n,{type:u,depthBuffer:!1,stencilBuffer:!1}),c=new et(t,n,{type:u,depthBuffer:!1,stencilBuffer:!1}));let r=i===!0&&S.some(e=>e.needsDepthTexture===!0);r!==(o.depthTexture!==null)&&(r===!0&&l===null&&(l=new li(t,n),a===!0&&(l.format=g,l.type=p)),o.dispose(),o.depthTexture=r?l:null,o.resolveDepthBuffer=r,o.storeMultisampledDepthBuffer=r);for(let e=0;e<S.length;e++){let i=S[e];i.setSize&&i.setSize(t,n),r&&i.needsDepthTexture===!0&&i.setDepthTexture&&i.setDepthTexture(l)}},this.begin=function(e,t){if(y||e.toneMapping===0&&S.length===0)return!1;if(x=t,t!==null){let e=t.width,n=t.height;(o.width!==e||o.height!==n)&&this.setSize(e,n)}return C===!1&&e.setRenderTarget(o),b=e.toneMapping,e.toneMapping=0,!0},this.hasRenderPass=function(){return C},this.end=function(e,t){e.toneMapping=b,y=!0;let n=o,r=s;for(let i=0;i<S.length;i++){let a=S[i];a.enabled!==!1&&(a.render(e,r,n,t),a.needsSwap!==!1&&(n=r,r=r===s?c:s))}if(_!==e.outputColorSpace||v!==e.toneMapping){_=e.outputColorSpace,v=e.toneMapping,f.defines={},He.getTransfer(_)===`srgb`&&(f.defines.SRGB_TRANSFER=``);let t=Go[v];t&&(f.defines[t]=``),f.needsUpdate=!0}f.uniforms.tDiffuse.value=n.texture,e.setRenderTarget(x),e.render(m,h),x=null,y=!1},this.isCompositing=function(){return y},this.dispose=function(){o.dispose(),s!==null&&s.dispose(),c!==null&&c.dispose(),d.dispose(),f.dispose()}}var qo=new Ze,Jo=new li(1,1),Yo=new ui(1),Xo=new tt,Zo=new nt,Qo=new si,$o=[],es=[],ts=new Float32Array(16),ns=new Float32Array(9),rs=new Float32Array(4);function is(e,t,n){let r=e[0];if(r<=0||r>0)return e;let i=t*n,a=$o[i];if(a===void 0&&(a=new Float32Array(i),$o[i]=a),t!==0){r.toArray(a,0);for(let r=1,i=0;r!==t;++r)i+=n,e[r].toArray(a,i)}return a}function as(e,t){if(e.length!==t.length)return!1;for(let n=0,r=e.length;n<r;n++)if(e[n]!==t[n])return!1;return!0}function os(e,t){for(let n=0,r=t.length;n<r;n++)e[n]=t[n]}function ss(e,t){let n=es[t];n===void 0&&(n=new Int32Array(t),es[t]=n);for(let r=0;r!==t;++r)n[r]=e.allocateTextureUnit();return n}function cs(e,t){let n=this.cache;n[0]!==t&&(e.uniform1f(this.addr,t),n[0]=t)}function ls(e,t){let n=this.cache;if(t.x!==void 0)(n[0]!==t.x||n[1]!==t.y)&&(e.uniform2f(this.addr,t.x,t.y),n[0]=t.x,n[1]=t.y);else{if(as(n,t))return;e.uniform2fv(this.addr,t),os(n,t)}}function us(e,t){let n=this.cache;if(t.x!==void 0)(n[0]!==t.x||n[1]!==t.y||n[2]!==t.z)&&(e.uniform3f(this.addr,t.x,t.y,t.z),n[0]=t.x,n[1]=t.y,n[2]=t.z);else if(t.r!==void 0)(n[0]!==t.r||n[1]!==t.g||n[2]!==t.b)&&(e.uniform3f(this.addr,t.r,t.g,t.b),n[0]=t.r,n[1]=t.g,n[2]=t.b);else{if(as(n,t))return;e.uniform3fv(this.addr,t),os(n,t)}}function ds(e,t){let n=this.cache;if(t.x!==void 0)(n[0]!==t.x||n[1]!==t.y||n[2]!==t.z||n[3]!==t.w)&&(e.uniform4f(this.addr,t.x,t.y,t.z,t.w),n[0]=t.x,n[1]=t.y,n[2]=t.z,n[3]=t.w);else{if(as(n,t))return;e.uniform4fv(this.addr,t),os(n,t)}}function fs(e,t){let n=this.cache,r=t.elements;if(r===void 0){if(as(n,t))return;e.uniformMatrix2fv(this.addr,!1,t),os(n,t)}else{if(as(n,r))return;rs.set(r),e.uniformMatrix2fv(this.addr,!1,rs),os(n,r)}}function ps(e,t){let n=this.cache,r=t.elements;if(r===void 0){if(as(n,t))return;e.uniformMatrix3fv(this.addr,!1,t),os(n,t)}else{if(as(n,r))return;ns.set(r),e.uniformMatrix3fv(this.addr,!1,ns),os(n,r)}}function ms(e,t){let n=this.cache,r=t.elements;if(r===void 0){if(as(n,t))return;e.uniformMatrix4fv(this.addr,!1,t),os(n,t)}else{if(as(n,r))return;ts.set(r),e.uniformMatrix4fv(this.addr,!1,ts),os(n,r)}}function hs(e,t){let n=this.cache;n[0]!==t&&(e.uniform1i(this.addr,t),n[0]=t)}function gs(e,t){let n=this.cache;if(t.x!==void 0)(n[0]!==t.x||n[1]!==t.y)&&(e.uniform2i(this.addr,t.x,t.y),n[0]=t.x,n[1]=t.y);else{if(as(n,t))return;e.uniform2iv(this.addr,t),os(n,t)}}function _s(e,t){let n=this.cache;if(t.x!==void 0)(n[0]!==t.x||n[1]!==t.y||n[2]!==t.z)&&(e.uniform3i(this.addr,t.x,t.y,t.z),n[0]=t.x,n[1]=t.y,n[2]=t.z);else{if(as(n,t))return;e.uniform3iv(this.addr,t),os(n,t)}}function vs(e,t){let n=this.cache;if(t.x!==void 0)(n[0]!==t.x||n[1]!==t.y||n[2]!==t.z||n[3]!==t.w)&&(e.uniform4i(this.addr,t.x,t.y,t.z,t.w),n[0]=t.x,n[1]=t.y,n[2]=t.z,n[3]=t.w);else{if(as(n,t))return;e.uniform4iv(this.addr,t),os(n,t)}}function ys(e,t){let n=this.cache;n[0]!==t&&(e.uniform1ui(this.addr,t),n[0]=t)}function bs(e,t){let n=this.cache;if(t.x!==void 0)(n[0]!==t.x||n[1]!==t.y)&&(e.uniform2ui(this.addr,t.x,t.y),n[0]=t.x,n[1]=t.y);else{if(as(n,t))return;e.uniform2uiv(this.addr,t),os(n,t)}}function xs(e,t){let n=this.cache;if(t.x!==void 0)(n[0]!==t.x||n[1]!==t.y||n[2]!==t.z)&&(e.uniform3ui(this.addr,t.x,t.y,t.z),n[0]=t.x,n[1]=t.y,n[2]=t.z);else{if(as(n,t))return;e.uniform3uiv(this.addr,t),os(n,t)}}function Ss(e,t){let n=this.cache;if(t.x!==void 0)(n[0]!==t.x||n[1]!==t.y||n[2]!==t.z||n[3]!==t.w)&&(e.uniform4ui(this.addr,t.x,t.y,t.z,t.w),n[0]=t.x,n[1]=t.y,n[2]=t.z,n[3]=t.w);else{if(as(n,t))return;e.uniform4uiv(this.addr,t),os(n,t)}}function Cs(e){return e.version===0&&(e.compareFunction=519,e.needsUpdate=!0),e}function ws(e,t,n){let r=this.cache,i=n.allocateTextureUnit();r[0]!==i&&(e.uniform1i(this.addr,i),r[0]=i);let a;a=this.type===e.SAMPLER_2D_SHADOW?Cs(Jo):qo,n.setTexture2D(t||a,i)}function Ts(e,t,n){let r=this.cache,i=n.allocateTextureUnit();r[0]!==i&&(e.uniform1i(this.addr,i),r[0]=i),n.setTexture3D(t||Zo,i)}function Es(e,t,n){let r=this.cache,i=n.allocateTextureUnit();r[0]!==i&&(e.uniform1i(this.addr,i),r[0]=i);let a;a=this.type===e.SAMPLER_CUBE_SHADOW?Cs(Yo):Qo,n.setTextureCube(t||a,i)}function Ds(e,t,n){let r=this.cache,i=n.allocateTextureUnit();r[0]!==i&&(e.uniform1i(this.addr,i),r[0]=i),n.setTexture2DArray(t||Xo,i)}function Os(e){switch(e){case 5126:return cs;case 35664:return ls;case 35665:return us;case 35666:return ds;case 35674:return fs;case 35675:return ps;case 35676:return ms;case 5124:case 35670:return hs;case 35667:case 35671:return gs;case 35668:case 35672:return _s;case 35669:case 35673:return vs;case 5125:return ys;case 36294:return bs;case 36295:return xs;case 36296:return Ss;case 35678:case 36198:case 36298:case 36306:case 35682:return ws;case 35679:case 36299:case 36307:return Ts;case 35680:case 36300:case 36308:case 36293:return Es;case 36289:case 36303:case 36311:case 36292:return Ds}}function ks(e,t){e.uniform1fv(this.addr,t)}function As(e,t){let n=is(t,this.size,2);e.uniform2fv(this.addr,n)}function js(e,t){let n=is(t,this.size,3);e.uniform3fv(this.addr,n)}function Ms(e,t){let n=is(t,this.size,4);e.uniform4fv(this.addr,n)}function Ns(e,t){let n=is(t,this.size,4);e.uniformMatrix2fv(this.addr,!1,n)}function Ps(e,t){let n=is(t,this.size,9);e.uniformMatrix3fv(this.addr,!1,n)}function Fs(e,t){let n=is(t,this.size,16);e.uniformMatrix4fv(this.addr,!1,n)}function Is(e,t){e.uniform1iv(this.addr,t)}function Ls(e,t){e.uniform2iv(this.addr,t)}function Rs(e,t){e.uniform3iv(this.addr,t)}function zs(e,t){e.uniform4iv(this.addr,t)}function Bs(e,t){e.uniform1uiv(this.addr,t)}function Vs(e,t){e.uniform2uiv(this.addr,t)}function Hs(e,t){e.uniform3uiv(this.addr,t)}function Us(e,t){e.uniform4uiv(this.addr,t)}function Ws(e,t,n){let r=this.cache,i=t.length,a=ss(n,i);as(r,a)||(e.uniform1iv(this.addr,a),os(r,a));let o;o=this.type===e.SAMPLER_2D_SHADOW?Cs(Jo):qo;for(let e=0;e!==i;++e)n.setTexture2D(t[e]||o,a[e])}function Gs(e,t,n){let r=this.cache,i=t.length,a=ss(n,i);as(r,a)||(e.uniform1iv(this.addr,a),os(r,a));for(let e=0;e!==i;++e)n.setTexture3D(t[e]||Zo,a[e])}function Ks(e,t,n){let r=this.cache,i=t.length,a=ss(n,i);as(r,a)||(e.uniform1iv(this.addr,a),os(r,a));let o;o=this.type===e.SAMPLER_CUBE_SHADOW?Cs(Yo):Qo;for(let e=0;e!==i;++e)n.setTextureCube(t[e]||o,a[e])}function qs(e,t,n){let r=this.cache,i=t.length,a=ss(n,i);as(r,a)||(e.uniform1iv(this.addr,a),os(r,a));for(let e=0;e!==i;++e)n.setTexture2DArray(t[e]||Xo,a[e])}function Js(e){switch(e){case 5126:return ks;case 35664:return As;case 35665:return js;case 35666:return Ms;case 35674:return Ns;case 35675:return Ps;case 35676:return Fs;case 5124:case 35670:return Is;case 35667:case 35671:return Ls;case 35668:case 35672:return Rs;case 35669:case 35673:return zs;case 5125:return Bs;case 36294:return Vs;case 36295:return Hs;case 36296:return Us;case 35678:case 36198:case 36298:case 36306:case 35682:return Ws;case 35679:case 36299:case 36307:return Gs;case 35680:case 36300:case 36308:case 36293:return Ks;case 36289:case 36303:case 36311:case 36292:return qs}}var Ys=class{constructor(e,t,n){this.id=e,this.addr=n,this.cache=[],this.type=t.type,this.setValue=Os(t.type)}},Xs=class{constructor(e,t,n){this.id=e,this.addr=n,this.cache=[],this.type=t.type,this.size=t.size,this.setValue=Js(t.type)}},Zs=class{constructor(e){this.id=e,this.seq=[],this.map={}}setValue(e,t,n){let r=this.seq;for(let i=0,a=r.length;i!==a;++i){let a=r[i];a.setValue(e,t[a.id],n)}}},Qs=/(\w+)(\])?(\[|\.)?/g;function $s(e,t){e.seq.push(t),e.map[t.id]=t}function ec(e,t,n){let r=e.name,i=r.length;for(Qs.lastIndex=0;;){let a=Qs.exec(r),o=Qs.lastIndex,s=a[1],c=a[2]===`]`,l=a[3];if(c&&(s|=0),l===void 0||l===`[`&&o+2===i){$s(n,l===void 0?new Ys(s,e,t):new Xs(s,e,t));break}{let e=n.map[s];e===void 0&&(e=new Zs(s),$s(n,e)),n=e}}}var tc=class{constructor(e,t){this.seq=[],this.map={};let n=e.getProgramParameter(t,e.ACTIVE_UNIFORMS);for(let r=0;r<n;++r){let n=e.getActiveUniform(t,r);ec(n,e.getUniformLocation(t,n.name),this)}let r=[],i=[];for(let t of this.seq)t.type===e.SAMPLER_2D_SHADOW||t.type===e.SAMPLER_CUBE_SHADOW||t.type===e.SAMPLER_2D_ARRAY_SHADOW?r.push(t):i.push(t);r.length>0&&(this.seq=r.concat(i))}setValue(e,t,n,r){let i=this.map[t];i!==void 0&&i.setValue(e,n,r)}setOptional(e,t,n){let r=t[n];r!==void 0&&this.setValue(e,n,r)}static upload(e,t,n,r){for(let i=0,a=t.length;i!==a;++i){let a=t[i],o=n[a.id];o.needsUpdate!==!1&&a.setValue(e,o.value,r)}}static seqWithValue(e,t){let n=[];for(let r=0,i=e.length;r!==i;++r){let i=e[r];i.id in t&&n.push(i)}return n}};function nc(e,t,n){let r=e.createShader(t);return e.shaderSource(r,n),e.compileShader(r),r}var rc=37297,ic=0;function ac(e,t){let n=e.split(`
`),r=[],i=Math.max(t-6,0),a=Math.min(t+6,n.length);for(let e=i;e<a;e++){let i=e+1;r.push(`${i===t?`>`:` `} ${i}: ${n[e]}`)}return r.join(`
`)}var oc=new Re;function sc(e){He._getMatrix(oc,He.workingColorSpace,e);let t=`mat3( ${oc.elements.map(e=>e.toFixed(4))} )`;switch(He.getTransfer(e)){case j:return[t,`LinearTransferOETF`];case M:return[t,`sRGBTransferOETF`];default:return L(`WebGLProgram: Unsupported color space: `,e),[t,`LinearTransferOETF`]}}function cc(e,t,n){let r=e.getShaderParameter(t,e.COMPILE_STATUS),i=(e.getShaderInfoLog(t)||``).trim();if(r&&i===``)return``;let a=/ERROR: 0:(\d+)/.exec(i);if(a){let r=parseInt(a[1]);return n.toUpperCase()+`

`+i+`

`+ac(e.getShaderSource(t),r)}return i}function lc(e,t){let n=sc(t);return[`vec4 ${e}( vec4 value ) {`,`	return ${n[1]}( vec4( ${n[0]} * value.rgb, value.a ) );`,`}`].join(`
`)}var uc={1:`Linear`,2:`Reinhard`,3:`Cineon`,4:`ACESFilmic`,6:`AgX`,7:`Neutral`,5:`Custom`};function dc(e,t){let n=uc[t];return n===void 0?(L(`WebGLProgram: Unsupported toneMapping:`,t),`vec3 `+e+`( vec3 color ) { return LinearToneMapping( color ); }`):`vec3 `+e+`( vec3 color ) { return `+n+`ToneMapping( color ); }`}var fc=new W;function pc(){return He.getLuminanceCoefficients(fc),[`float luminance( const in vec3 rgb ) {`,`	const vec3 weights = vec3( ${fc.x.toFixed(4)}, ${fc.y.toFixed(4)}, ${fc.z.toFixed(4)} );`,`	return dot( weights, rgb );`,`}`].join(`
`)}function mc(e){return[e.extensionClipCullDistance?`#extension GL_ANGLE_clip_cull_distance : require`:``,e.extensionMultiDraw?`#extension GL_ANGLE_multi_draw : require`:``].filter(_c).join(`
`)}function hc(e){let t=[];for(let n in e){let r=e[n];r!==!1&&t.push(`#define `+n+` `+r)}return t.join(`
`)}function gc(e,t){let n={},r=e.getProgramParameter(t,e.ACTIVE_ATTRIBUTES);for(let i=0;i<r;i++){let r=e.getActiveAttrib(t,i),a=r.name,o=1;r.type===e.FLOAT_MAT2&&(o=2),r.type===e.FLOAT_MAT3&&(o=3),r.type===e.FLOAT_MAT4&&(o=4),n[a]={type:r.type,location:e.getAttribLocation(t,a),locationSize:o}}return n}function _c(e){return e!==``}function vc(e,t){let n=t.numSpotLightShadows+t.numSpotLightMaps-t.numSpotLightShadowsWithMaps;return e.replace(/NUM_SUN_LIGHTS/g,t.numSunLights).replace(/NUM_DIR_LIGHTS/g,t.numDirLights).replace(/NUM_SPOT_LIGHTS/g,t.numSpotLights).replace(/NUM_SPOT_LIGHT_MAPS/g,t.numSpotLightMaps).replace(/NUM_SPOT_LIGHT_COORDS/g,n).replace(/NUM_RECT_AREA_LIGHTS/g,t.numRectAreaLights).replace(/NUM_POINT_LIGHTS/g,t.numPointLights).replace(/NUM_HEMI_LIGHTS/g,t.numHemiLights).replace(/NUM_SUN_LIGHT_SHADOWS/g,t.numSunLightShadows).replace(/NUM_DIR_LIGHT_SHADOWS/g,t.numDirLightShadows).replace(/NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS/g,t.numSpotLightShadowsWithMaps).replace(/NUM_SPOT_LIGHT_SHADOWS/g,t.numSpotLightShadows).replace(/NUM_POINT_LIGHT_SHADOWS/g,t.numPointLightShadows).replace(/NUM_LIGHT_PROBE_GRIDS/g,t.numLightProbeGrids)}function yc(e,t){return e.replace(/NUM_CLIPPING_PLANES/g,t.numClippingPlanes).replace(/UNION_CLIPPING_PLANES/g,t.numClippingPlanes-t.numClipIntersection)}var bc=/^[ \t]*#include +<([\w\d./]+)>/gm;function xc(e){return e.replace(bc,Sc)}function Sc(e,t){let n=uo[t];if(n===void 0)throw Error(`THREE.WebGLProgram: Can not resolve #include <`+t+`>`);return xc(n)}var Cc=/#pragma unroll_loop_start\s+for\s*\(\s*int\s+i\s*=\s*(\d+)\s*;\s*i\s*<\s*(\d+)\s*;\s*i\s*\+\+\s*\)\s*{([\s\S]+?)}\s+#pragma unroll_loop_end/g;function wc(e){return e.replace(Cc,Tc)}function Tc(e,t,n,r){let i=``;for(let e=parseInt(t);e<parseInt(n);e++)i+=r.replace(/\[\s*i\s*\]/g,`[ `+e+` ]`).replace(/UNROLLED_LOOP_INDEX/g,e);return i}function Ec(e){let t=`precision ${e.precision} float;
	precision ${e.precision} int;
	precision ${e.precision} sampler2D;
	precision ${e.precision} samplerCube;
	precision ${e.precision} sampler3D;
	precision ${e.precision} sampler2DArray;
	precision ${e.precision} sampler2DShadow;
	precision ${e.precision} samplerCubeShadow;
	precision ${e.precision} sampler2DArrayShadow;
	precision ${e.precision} isampler2D;
	precision ${e.precision} isampler3D;
	precision ${e.precision} isamplerCube;
	precision ${e.precision} isampler2DArray;
	precision ${e.precision} usampler2D;
	precision ${e.precision} usampler3D;
	precision ${e.precision} usamplerCube;
	precision ${e.precision} usampler2DArray;
	`;return e.precision===`highp`?t+=`
#define HIGH_PRECISION`:e.precision===`mediump`?t+=`
#define MEDIUM_PRECISION`:e.precision===`lowp`&&(t+=`
#define LOW_PRECISION`),t}var Dc={1:`SHADOWMAP_TYPE_PCF`,3:`SHADOWMAP_TYPE_VSM`};function Oc(e){return Dc[e.shadowMapType]||`SHADOWMAP_TYPE_BASIC`}var kc={302:`ENVMAP_MODE_REFRACTION`};function Ac(e){return e.envMap===!1?`ENVMAP_MODE_REFLECTION`:kc[e.envMapMode]||`ENVMAP_MODE_REFLECTION`}var jc={0:`ENVMAP_BLENDING_MULTIPLY`,1:`ENVMAP_BLENDING_MIX`,2:`ENVMAP_BLENDING_ADD`};function Mc(e){return e.envMap===!1?`ENVMAP_BLENDING_NONE`:jc[e.combine]||`ENVMAP_BLENDING_NONE`}function Nc(e,t,n,r){let i=e.getContext(),a=n.defines,o=n.vertexShader,s=n.fragmentShader,c=Oc(n),l=n.envMapPMREM===!0?`ENVMAP_TYPE_PMREM`:`ENVMAP_TYPE_CUBE`,u=Ac(n),d=Mc(n),f=mc(n),p=hc(a),m=i.createProgram(),h,g,_=n.glslVersion?`#version `+n.glslVersion+`
`:``;n.isRawShaderMaterial?(h=[`#define SHADER_TYPE `+n.shaderType,`#define SHADER_NAME `+n.shaderName,p].filter(_c).join(`
`),h.length>0&&(h+=`
`),g=[`#define SHADER_TYPE `+n.shaderType,`#define SHADER_NAME `+n.shaderName,p].filter(_c).join(`
`),g.length>0&&(g+=`
`)):(h=[Ec(n),`#define SHADER_TYPE `+n.shaderType,`#define SHADER_NAME `+n.shaderName,p,n.extensionClipCullDistance?`#define USE_CLIP_DISTANCE`:``,n.batching?`#define USE_BATCHING`:``,n.batchingColor?`#define USE_BATCHING_COLOR`:``,n.instancing?`#define USE_INSTANCING`:``,n.instancingColor?`#define USE_INSTANCING_COLOR`:``,n.instancingMorph?`#define USE_INSTANCING_MORPH`:``,n.useFog&&n.fog?`#define USE_FOG`:``,n.useFog&&n.fogExp2?`#define FOG_EXP2`:``,n.map?`#define USE_MAP`:``,n.envMap?`#define USE_ENVMAP`:``,n.envMap?`#define `+u:``,n.lightMap?`#define USE_LIGHTMAP`:``,n.aoMap?`#define USE_AOMAP`:``,n.bumpMap?`#define USE_BUMPMAP`:``,n.normalMap?`#define USE_NORMALMAP`:``,n.normalMapObjectSpace?`#define USE_NORMALMAP_OBJECTSPACE`:``,n.normalMapTangentSpace?`#define USE_NORMALMAP_TANGENTSPACE`:``,n.displacementMap?`#define USE_DISPLACEMENTMAP`:``,n.emissiveMap?`#define USE_EMISSIVEMAP`:``,n.anisotropy?`#define USE_ANISOTROPY`:``,n.anisotropyMap?`#define USE_ANISOTROPYMAP`:``,n.clearcoatMap?`#define USE_CLEARCOATMAP`:``,n.clearcoatRoughnessMap?`#define USE_CLEARCOAT_ROUGHNESSMAP`:``,n.clearcoatNormalMap?`#define USE_CLEARCOAT_NORMALMAP`:``,n.diffuseRoughnessMap?`#define USE_DIFFUSE_ROUGHNESSMAP`:``,n.iridescenceMap?`#define USE_IRIDESCENCEMAP`:``,n.iridescenceThicknessMap?`#define USE_IRIDESCENCE_THICKNESSMAP`:``,n.specularMap?`#define USE_SPECULARMAP`:``,n.specularColorMap?`#define USE_SPECULAR_COLORMAP`:``,n.specularIntensityMap?`#define USE_SPECULAR_INTENSITYMAP`:``,n.roughnessMap?`#define USE_ROUGHNESSMAP`:``,n.metalnessMap?`#define USE_METALNESSMAP`:``,n.alphaMap?`#define USE_ALPHAMAP`:``,n.alphaHash?`#define USE_ALPHAHASH`:``,n.transmission?`#define USE_TRANSMISSION`:``,n.transmissionMap?`#define USE_TRANSMISSIONMAP`:``,n.thicknessMap?`#define USE_THICKNESSMAP`:``,n.sheenColorMap?`#define USE_SHEEN_COLORMAP`:``,n.sheenRoughnessMap?`#define USE_SHEEN_ROUGHNESSMAP`:``,n.mapUv?`#define MAP_UV `+n.mapUv:``,n.alphaMapUv?`#define ALPHAMAP_UV `+n.alphaMapUv:``,n.lightMapUv?`#define LIGHTMAP_UV `+n.lightMapUv:``,n.aoMapUv?`#define AOMAP_UV `+n.aoMapUv:``,n.emissiveMapUv?`#define EMISSIVEMAP_UV `+n.emissiveMapUv:``,n.bumpMapUv?`#define BUMPMAP_UV `+n.bumpMapUv:``,n.normalMapUv?`#define NORMALMAP_UV `+n.normalMapUv:``,n.displacementMapUv?`#define DISPLACEMENTMAP_UV `+n.displacementMapUv:``,n.metalnessMapUv?`#define METALNESSMAP_UV `+n.metalnessMapUv:``,n.roughnessMapUv?`#define ROUGHNESSMAP_UV `+n.roughnessMapUv:``,n.anisotropyMapUv?`#define ANISOTROPYMAP_UV `+n.anisotropyMapUv:``,n.clearcoatMapUv?`#define CLEARCOATMAP_UV `+n.clearcoatMapUv:``,n.clearcoatNormalMapUv?`#define CLEARCOAT_NORMALMAP_UV `+n.clearcoatNormalMapUv:``,n.clearcoatRoughnessMapUv?`#define CLEARCOAT_ROUGHNESSMAP_UV `+n.clearcoatRoughnessMapUv:``,n.diffuseRoughnessMapUv?`#define DIFFUSE_ROUGHNESSMAP_UV `+n.diffuseRoughnessMapUv:``,n.iridescenceMapUv?`#define IRIDESCENCEMAP_UV `+n.iridescenceMapUv:``,n.iridescenceThicknessMapUv?`#define IRIDESCENCE_THICKNESSMAP_UV `+n.iridescenceThicknessMapUv:``,n.sheenColorMapUv?`#define SHEEN_COLORMAP_UV `+n.sheenColorMapUv:``,n.sheenRoughnessMapUv?`#define SHEEN_ROUGHNESSMAP_UV `+n.sheenRoughnessMapUv:``,n.specularMapUv?`#define SPECULARMAP_UV `+n.specularMapUv:``,n.specularColorMapUv?`#define SPECULAR_COLORMAP_UV `+n.specularColorMapUv:``,n.specularIntensityMapUv?`#define SPECULAR_INTENSITYMAP_UV `+n.specularIntensityMapUv:``,n.transmissionMapUv?`#define TRANSMISSIONMAP_UV `+n.transmissionMapUv:``,n.thicknessMapUv?`#define THICKNESSMAP_UV `+n.thicknessMapUv:``,n.vertexTangents&&n.flatShading===!1?`#define USE_TANGENT`:``,n.vertexNormals?`#define HAS_NORMAL`:``,n.vertexColors?`#define USE_COLOR`:``,n.vertexAlphas?`#define USE_COLOR_ALPHA`:``,n.vertexUv1s?`#define USE_UV1`:``,n.vertexUv2s?`#define USE_UV2`:``,n.vertexUv3s?`#define USE_UV3`:``,n.pointsUvs?`#define USE_POINTS_UV`:``,n.flatShading?`#define FLAT_SHADED`:``,n.skinning?`#define USE_SKINNING`:``,n.morphTargets?`#define USE_MORPHTARGETS`:``,n.morphNormals&&n.flatShading===!1?`#define USE_MORPHNORMALS`:``,n.morphColors?`#define USE_MORPHCOLORS`:``,n.morphTargetsCount>0?`#define MORPHTARGETS_TEXTURE_STRIDE `+n.morphTextureStride:``,n.morphTargetsCount>0?`#define MORPHTARGETS_COUNT `+n.morphTargetsCount:``,n.doubleSided?`#define DOUBLE_SIDED`:``,n.flipSided?`#define FLIP_SIDED`:``,n.shadowMapEnabled?`#define USE_SHADOWMAP`:``,n.shadowMapEnabled?`#define `+c:``,n.sizeAttenuation?`#define USE_SIZEATTENUATION`:``,n.numLightProbes>0?`#define USE_LIGHT_PROBES`:``,n.logarithmicDepthBuffer?`#define USE_LOGARITHMIC_DEPTH_BUFFER`:``,n.reversedDepthBuffer?`#define USE_REVERSED_DEPTH_BUFFER`:``,`uniform mat4 modelMatrix;`,`uniform mat4 modelViewMatrix;`,`uniform mat4 projectionMatrix;`,`uniform mat4 viewMatrix;`,`uniform mat3 normalMatrix;`,`uniform vec3 cameraPosition;`,`uniform bool isOrthographic;`,`#ifdef USE_INSTANCING`,`	attribute mat4 instanceMatrix;`,`#endif`,`#ifdef USE_INSTANCING_COLOR`,`	attribute vec3 instanceColor;`,`#endif`,`#ifdef USE_INSTANCING_MORPH`,`	uniform sampler2D morphTexture;`,`#endif`,`attribute vec3 position;`,`attribute vec3 normal;`,`attribute vec2 uv;`,`#ifdef USE_UV1`,`	attribute vec2 uv1;`,`#endif`,`#ifdef USE_UV2`,`	attribute vec2 uv2;`,`#endif`,`#ifdef USE_UV3`,`	attribute vec2 uv3;`,`#endif`,`#ifdef USE_TANGENT`,`	attribute vec4 tangent;`,`#endif`,`#if defined( USE_COLOR_ALPHA )`,`	attribute vec4 color;`,`#elif defined( USE_COLOR )`,`	attribute vec3 color;`,`#endif`,`#ifdef USE_SKINNING`,`	attribute vec4 skinIndex;`,`	attribute vec4 skinWeight;`,`#endif`,`
`].filter(_c).join(`
`),g=[Ec(n),`#define SHADER_TYPE `+n.shaderType,`#define SHADER_NAME `+n.shaderName,p,n.useFog&&n.fog?`#define USE_FOG`:``,n.useFog&&n.fogExp2?`#define FOG_EXP2`:``,n.alphaToCoverage?`#define ALPHA_TO_COVERAGE`:``,n.map?`#define USE_MAP`:``,n.matcap?`#define USE_MATCAP`:``,n.envMap?`#define USE_ENVMAP`:``,n.envMap?`#define `+l:``,n.envMap?`#define `+u:``,n.envMap?`#define `+d:``,n.envMapPMREM?`#define ENVMAP_MAX_LOD `+n.envMapMaxLod+`.0`:``,n.envMapPMREM?`#define ENVMAP_SIZE `+n.envMapSize+`.0`:``,n.lightMap?`#define USE_LIGHTMAP`:``,n.aoMap?`#define USE_AOMAP`:``,n.bumpMap?`#define USE_BUMPMAP`:``,n.normalMap?`#define USE_NORMALMAP`:``,n.normalMapObjectSpace?`#define USE_NORMALMAP_OBJECTSPACE`:``,n.normalMapTangentSpace?`#define USE_NORMALMAP_TANGENTSPACE`:``,n.packedNormalMap?`#define USE_PACKED_NORMALMAP`:``,n.emissiveMap?`#define USE_EMISSIVEMAP`:``,n.anisotropy?`#define USE_ANISOTROPY`:``,n.anisotropyMap?`#define USE_ANISOTROPYMAP`:``,n.clearcoat?`#define USE_CLEARCOAT`:``,n.clearcoatMap?`#define USE_CLEARCOATMAP`:``,n.clearcoatRoughnessMap?`#define USE_CLEARCOAT_ROUGHNESSMAP`:``,n.clearcoatNormalMap?`#define USE_CLEARCOAT_NORMALMAP`:``,n.diffuseRoughness?`#define USE_DIFFUSE_ROUGHNESS`:``,n.diffuseRoughnessMap?`#define USE_DIFFUSE_ROUGHNESSMAP`:``,n.dispersion?`#define USE_DISPERSION`:``,n.retroreflection?`#define USE_RETROREFLECTION`:``,n.iridescence?`#define USE_IRIDESCENCE`:``,n.iridescenceMap?`#define USE_IRIDESCENCEMAP`:``,n.iridescenceThicknessMap?`#define USE_IRIDESCENCE_THICKNESSMAP`:``,n.specularMap?`#define USE_SPECULARMAP`:``,n.specularColorMap?`#define USE_SPECULAR_COLORMAP`:``,n.specularIntensityMap?`#define USE_SPECULAR_INTENSITYMAP`:``,n.roughnessMap?`#define USE_ROUGHNESSMAP`:``,n.metalnessMap?`#define USE_METALNESSMAP`:``,n.alphaMap?`#define USE_ALPHAMAP`:``,n.alphaTest?`#define USE_ALPHATEST`:``,n.alphaHash?`#define USE_ALPHAHASH`:``,n.sheen?`#define USE_SHEEN`:``,n.sheenColorMap?`#define USE_SHEEN_COLORMAP`:``,n.sheenRoughnessMap?`#define USE_SHEEN_ROUGHNESSMAP`:``,n.transmission?`#define USE_TRANSMISSION`:``,n.transmissionMap?`#define USE_TRANSMISSIONMAP`:``,n.thicknessMap?`#define USE_THICKNESSMAP`:``,n.vertexTangents&&n.flatShading===!1?`#define USE_TANGENT`:``,n.vertexColors||n.instancingColor?`#define USE_COLOR`:``,n.vertexAlphas||n.batchingColor?`#define USE_COLOR_ALPHA`:``,n.vertexUv1s?`#define USE_UV1`:``,n.vertexUv2s?`#define USE_UV2`:``,n.vertexUv3s?`#define USE_UV3`:``,n.pointsUvs?`#define USE_POINTS_UV`:``,n.gradientMap?`#define USE_GRADIENTMAP`:``,n.flatShading?`#define FLAT_SHADED`:``,n.doubleSided?`#define DOUBLE_SIDED`:``,n.flipSided?`#define FLIP_SIDED`:``,n.shadowMapEnabled?`#define USE_SHADOWMAP`:``,n.shadowMapEnabled?`#define `+c:``,n.premultipliedAlpha?`#define PREMULTIPLIED_ALPHA`:``,n.numLightProbes>0?`#define USE_LIGHT_PROBES`:``,n.decodeVideoTexture?`#define DECODE_VIDEO_TEXTURE`:``,n.decodeVideoTextureEmissive?`#define DECODE_VIDEO_TEXTURE_EMISSIVE`:``,n.logarithmicDepthBuffer?`#define USE_LOGARITHMIC_DEPTH_BUFFER`:``,n.reversedDepthBuffer?`#define USE_REVERSED_DEPTH_BUFFER`:``,`uniform mat4 viewMatrix;`,`uniform vec3 cameraPosition;`,`uniform bool isOrthographic;`,n.toneMapping===0?``:`#define TONE_MAPPING`,n.toneMapping===0?``:uo.tonemapping_pars_fragment,n.toneMapping===0?``:dc(`toneMapping`,n.toneMapping),n.dithering?`#define DITHERING`:``,n.opaque?`#define OPAQUE`:``,uo.colorspace_pars_fragment,lc(`linearToOutputTexel`,n.outputColorSpace),pc(),n.useDepthPacking?`#define DEPTH_PACKING `+n.depthPacking:``,`
`].filter(_c).join(`
`)),o=xc(o),o=vc(o,n),o=yc(o,n),s=xc(s),s=vc(s,n),s=yc(s,n),o=wc(o),s=wc(s),n.isRawShaderMaterial!==!0&&(_=`#version 300 es
`,h=[f,`#define attribute in`,`#define varying out`,`#define texture2D texture`].join(`
`)+`
`+h,g=[`#define varying in`,n.glslVersion===`300 es`?``:`layout(location = 0) out highp vec4 pc_fragColor;`,n.glslVersion===`300 es`?``:`#define gl_FragColor pc_fragColor`,`#define gl_FragDepthEXT gl_FragDepth`,`#define texture2D texture`,`#define textureCube texture`,`#define texture2DProj textureProj`,`#define texture2DLodEXT textureLod`,`#define texture2DProjLodEXT textureProjLod`,`#define textureCubeLodEXT textureLod`,`#define texture2DGradEXT textureGrad`,`#define texture2DProjGradEXT textureProjGrad`,`#define textureCubeGradEXT textureGrad`].join(`
`)+`
`+g);let v=_+h+o,y=_+g+s,b=nc(i,i.VERTEX_SHADER,v),x=nc(i,i.FRAGMENT_SHADER,y);i.attachShader(m,b),i.attachShader(m,x),n.index0AttributeName===void 0?n.hasPositionAttribute===!0&&i.bindAttribLocation(m,0,`position`):i.bindAttribLocation(m,0,n.index0AttributeName),i.linkProgram(m);function S(t){if(e.debug.checkShaderErrors){let n=i.getProgramInfoLog(m)||``,r=i.getShaderInfoLog(b)||``,a=i.getShaderInfoLog(x)||``,o=n.trim(),s=r.trim(),c=a.trim(),l=!0,u=!0;if(i.getProgramParameter(m,i.LINK_STATUS)===!1){if(l=!1,typeof e.debug.onShaderError==`function`)e.debug.onShaderError(i,m,b,x);else{let e=cc(i,b,`vertex`),n=cc(i,x,`fragment`);R(`WebGLProgram: Shader Error `+i.getError()+` - VALIDATE_STATUS `+i.getProgramParameter(m,i.VALIDATE_STATUS)+`

Material Name: `+t.name+`
Material Type: `+t.type+`

Program Info Log: `+o+`
`+e+`
`+n)}}else o===``?(s===``||c===``)&&(u=!1):L(`WebGLProgram: Program Info Log:`,o);u&&(t.diagnostics={runnable:l,programLog:o,vertexShader:{log:s,prefix:h},fragmentShader:{log:c,prefix:g}})}i.deleteShader(b),i.deleteShader(x),C=new tc(i,m),w=gc(i,m)}let C;this.getUniforms=function(){return C===void 0&&S(this),C};let w;this.getAttributes=function(){return w===void 0&&S(this),w};let T=n.rendererExtensionParallelShaderCompile===!1;return this.isReady=function(){return T===!1&&(T=i.getProgramParameter(m,rc)),T},this.destroy=function(){r.releaseStatesOfProgram(this),i.deleteProgram(m),this.program=void 0},this.type=n.shaderType,this.name=n.shaderName,this.id=ic++,this.cacheKey=t,this.usedTimes=1,this.program=m,this.vertexShader=b,this.fragmentShader=x,this}var Pc=0,Fc=class{constructor(){this.shaderCache=new Map,this.materialCache=new Map}update(e,t,n){let r=this._getShaderCacheForMaterial(e);return r.has(t)===!1&&(r.add(t),t.usedTimes++),r.has(n)===!1&&(r.add(n),n.usedTimes++),this}remove(e){let t=this.materialCache.get(e);for(let e of t)e.usedTimes--,e.usedTimes===0&&this.shaderCache.delete(e.code);return this.materialCache.delete(e),this}getVertexShaderStage(e){return this._getShaderStage(e.vertexShader)}getFragmentShaderStage(e){return this._getShaderStage(e.fragmentShader)}dispose(){this.shaderCache.clear(),this.materialCache.clear()}_getShaderCacheForMaterial(e){let t=this.materialCache,n=t.get(e);return n===void 0&&(n=new Set,t.set(e,n)),n}_getShaderStage(e){let t=this.shaderCache,n=t.get(e);return n===void 0&&(n=new Ic(e),t.set(e,n)),n}},Ic=class{constructor(e){this.id=Pc++,this.code=e,this.usedTimes=0}};function Lc(e){return e===1030||e===37490||e===36285}function Rc(e,t,n,r,i,a){let o=new mt,s=new Fc,c=new Set,l=[],u=new Map,d=r.logarithmicDepthBuffer,f={MeshDepthMaterial:`depth`,MeshDistanceMaterial:`distance`,MeshNormalMaterial:`normal`,MeshBasicMaterial:`basic`,MeshLambertMaterial:`lambert`,MeshPhongMaterial:`phong`,MeshToonMaterial:`toon`,MeshStandardMaterial:`physical`,MeshPhysicalMaterial:`physical`,MeshMatcapMaterial:`matcap`,LineBasicMaterial:`basic`,LineDashedMaterial:`dashed`,PointsMaterial:`points`,ShadowMaterial:`shadow`,SpriteMaterial:`sprite`};function p(e){return c.add(e),e===0?`uv`:`uv${e}`}function m(i,o,l,u,m,h){let g=u.fog,_=m.geometry,v=i.isMeshStandardMaterial||i.isMeshLambertMaterial||i.isMeshPhongMaterial?u.environment:null,y=i.isMeshStandardMaterial||i.isMeshLambertMaterial&&!i.envMap||i.isMeshPhongMaterial&&!i.envMap,b=t.get(i.envMap||v,y),x=f[i.type],S=r.precision;i.precision!==null&&(S=r.getMaxPrecision(i.precision),S!==i.precision&&L(`WebGLProgram.getParameters:`,i.precision,`not supported, using`,S,`instead.`));let C=_.morphAttributes.position||_.morphAttributes.normal||_.morphAttributes.color,w=C===void 0?0:C.length,T=0;_.morphAttributes.position!==void 0&&(T=1),_.morphAttributes.normal!==void 0&&(T=2),_.morphAttributes.color!==void 0&&(T=3);let E,D,O,k;if(x){let e=fo[x];E=e.vertexShader,D=e.fragmentShader}else{E=i.vertexShader,D=i.fragmentShader;let e=s.getVertexShaderStage(i),t=s.getFragmentShaderStage(i);s.update(i,e,t),O=e.id,k=t.id}let A=e.getRenderTarget(),j=e.state.buffers.depth.getReversed(),M=m.isInstancedMesh===!0,N=m.isBatchedMesh===!0,P=!!i.map,ee=!!i.matcap,te=!!b,ne=te&&b.isPMREMTexture===!0,F=!!i.aoMap,re=!!i.lightMap,ie=!!i.bumpMap&&i.wireframe===!1,ae=!!i.normalMap,oe=!!i.displacementMap,I=!!i.emissiveMap,R=!!i.metalnessMap,z=!!i.roughnessMap,se=i.anisotropy>0,ce=i.clearcoat>0,B=i.diffuseRoughness>0,le=i.dispersion>0,ue=i.retroreflectivity>0,de=i.iridescence>0,fe=i.sheen>0,pe=i.transmission>0,V=se&&!!i.anisotropyMap,me=ce&&!!i.clearcoatMap,he=ce&&!!i.clearcoatNormalMap,ge=ce&&!!i.clearcoatRoughnessMap,_e=B&&!!i.diffuseRoughnessMap,ve=de&&!!i.iridescenceMap,ye=de&&!!i.iridescenceThicknessMap,be=fe&&!!i.sheenColorMap,xe=fe&&!!i.sheenRoughnessMap,Se=!!i.specularMap,Ce=!!i.specularColorMap,we=!!i.specularIntensityMap,Te=pe&&!!i.transmissionMap,Ee=pe&&!!i.thicknessMap,De=!!i.gradientMap,Oe=!!i.alphaMap,ke=i.alphaTest>0,Ae=!!i.alphaHash,je=!!i.extensions,Me=0;i.toneMapped&&(A===null||A.isXRRenderTarget===!0)&&(Me=e.toneMapping);let Ne=ne?b.isCompressedCubeTexture?b.image[0].mipmaps:b.mipmaps:null,Pe={shaderID:x,shaderType:i.type,shaderName:i.name,vertexShader:E,fragmentShader:D,defines:i.defines,customVertexShaderID:O,customFragmentShaderID:k,isRawShaderMaterial:i.isRawShaderMaterial===!0,glslVersion:i.glslVersion,precision:S,batching:N,batchingColor:N&&m._colorsTexture!==null,instancing:M,instancingColor:M&&m.instanceColor!==null,instancingMorph:M&&m.morphTexture!==null,outputColorSpace:A===null?e.outputColorSpace:A.isXRRenderTarget===!0?A.texture.colorSpace:He.workingColorSpace,alphaToCoverage:!!i.alphaToCoverage,map:P,matcap:ee,envMap:te,envMapMode:te&&b.mapping,envMapPMREM:ne,envMapMaxLod:ne?Ne.length-1:null,envMapSize:ne?Ne[0].width:null,aoMap:F,lightMap:re,bumpMap:ie,normalMap:ae,displacementMap:oe,emissiveMap:I,normalMapObjectSpace:ae&&i.normalMapType===1,normalMapTangentSpace:ae&&i.normalMapType===0,packedNormalMap:ae&&i.normalMapType===0&&Lc(i.normalMap.format),metalnessMap:R,roughnessMap:z,anisotropy:se,anisotropyMap:V,clearcoat:ce,clearcoatMap:me,clearcoatNormalMap:he,clearcoatRoughnessMap:ge,diffuseRoughness:B,diffuseRoughnessMap:_e,dispersion:le,retroreflection:ue,iridescence:de,iridescenceMap:ve,iridescenceThicknessMap:ye,sheen:fe,sheenColorMap:be,sheenRoughnessMap:xe,specularMap:Se,specularColorMap:Ce,specularIntensityMap:we,transmission:pe,transmissionMap:Te,thicknessMap:Ee,gradientMap:De,opaque:i.transparent===!1&&i.blending===1&&i.alphaToCoverage===!1,alphaMap:Oe,alphaTest:ke,alphaHash:Ae,combine:i.combine,mapUv:P&&p(i.map.channel),aoMapUv:F&&p(i.aoMap.channel),lightMapUv:re&&p(i.lightMap.channel),bumpMapUv:ie&&p(i.bumpMap.channel),normalMapUv:ae&&p(i.normalMap.channel),displacementMapUv:oe&&p(i.displacementMap.channel),emissiveMapUv:I&&p(i.emissiveMap.channel),metalnessMapUv:R&&p(i.metalnessMap.channel),roughnessMapUv:z&&p(i.roughnessMap.channel),anisotropyMapUv:V&&p(i.anisotropyMap.channel),clearcoatMapUv:me&&p(i.clearcoatMap.channel),clearcoatNormalMapUv:he&&p(i.clearcoatNormalMap.channel),clearcoatRoughnessMapUv:ge&&p(i.clearcoatRoughnessMap.channel),diffuseRoughnessMapUv:_e&&p(i.diffuseRoughnessMap.channel),iridescenceMapUv:ve&&p(i.iridescenceMap.channel),iridescenceThicknessMapUv:ye&&p(i.iridescenceThicknessMap.channel),sheenColorMapUv:be&&p(i.sheenColorMap.channel),sheenRoughnessMapUv:xe&&p(i.sheenRoughnessMap.channel),specularMapUv:Se&&p(i.specularMap.channel),specularColorMapUv:Ce&&p(i.specularColorMap.channel),specularIntensityMapUv:we&&p(i.specularIntensityMap.channel),transmissionMapUv:Te&&p(i.transmissionMap.channel),thicknessMapUv:Ee&&p(i.thicknessMap.channel),alphaMapUv:Oe&&p(i.alphaMap.channel),vertexTangents:!!_.attributes.tangent&&(ae||se),vertexNormals:!!_.attributes.normal,vertexColors:i.vertexColors,vertexAlphas:i.vertexColors===!0&&!!_.attributes.color&&_.attributes.color.itemSize===4,pointsUvs:m.isPoints===!0&&!!_.attributes.uv&&(P||Oe),fog:!!g,useFog:i.fog===!0,fogExp2:!!g&&g.isFogExp2,flatShading:i.wireframe===!1&&(i.flatShading===!0||_.attributes.normal===void 0&&ae===!1&&(i.isMeshLambertMaterial||i.isMeshPhongMaterial||i.isMeshStandardMaterial||i.isMeshPhysicalMaterial)),sizeAttenuation:i.sizeAttenuation===!0,logarithmicDepthBuffer:d,reversedDepthBuffer:j,skinning:m.isSkinnedMesh===!0,hasPositionAttribute:_.attributes.position!==void 0,morphTargets:_.morphAttributes.position!==void 0,morphNormals:_.morphAttributes.normal!==void 0,morphColors:_.morphAttributes.color!==void 0,morphTargetsCount:w,morphTextureStride:T,numSunLights:o.sun.length,numDirLights:o.directional.length,numPointLights:o.point.length,numSpotLights:o.spot.length,numSpotLightMaps:o.spotLightMap.length,numRectAreaLights:o.rectArea.length,numHemiLights:o.hemi.length,numSunLightShadows:o.sunShadowMap.length,numDirLightShadows:o.directionalShadowMap.length,numPointLightShadows:o.pointShadowMap.length,numSpotLightShadows:o.spotShadowMap.length,numSpotLightShadowsWithMaps:o.numSpotLightShadowsWithMaps,numLightProbes:o.numLightProbes,numLightProbeGrids:h.filter(e=>e.texture!==null).length,numClippingPlanes:a.numPlanes,numClipIntersection:a.numIntersection,dithering:i.dithering,shadowMapEnabled:e.shadowMap.enabled&&l.length>0,shadowMapType:e.shadowMap.type,toneMapping:Me,decodeVideoTexture:P&&i.map.isVideoTexture===!0&&He.getTransfer(i.map.colorSpace)===`srgb`,decodeVideoTextureEmissive:I&&i.emissiveMap.isVideoTexture===!0&&He.getTransfer(i.emissiveMap.colorSpace)===`srgb`,premultipliedAlpha:i.premultipliedAlpha,doubleSided:i.side===2,flipSided:i.side===1,useDepthPacking:i.depthPacking>=0,depthPacking:i.depthPacking||0,index0AttributeName:i.index0AttributeName,extensionClipCullDistance:je&&i.extensions.clipCullDistance===!0&&n.has(`WEBGL_clip_cull_distance`),extensionMultiDraw:(je&&i.extensions.multiDraw===!0||N)&&n.has(`WEBGL_multi_draw`),rendererExtensionParallelShaderCompile:n.has(`KHR_parallel_shader_compile`),customProgramCacheKey:i.customProgramCacheKey()};return Pe.vertexUv1s=c.has(1),Pe.vertexUv2s=c.has(2),Pe.vertexUv3s=c.has(3),c.clear(),Pe}function h(t){let n=[];if(t.shaderID?n.push(t.shaderID):(n.push(t.customVertexShaderID),n.push(t.customFragmentShaderID)),t.defines!==void 0)for(let e in t.defines)n.push(e),n.push(t.defines[e]);return t.isRawShaderMaterial===!1&&(g(n,t),_(n,t),n.push(e.outputColorSpace)),n.push(t.customProgramCacheKey),n.join()}function g(e,t){e.push(t.precision),e.push(t.outputColorSpace),e.push(t.envMapMode),e.push(t.envMapPMREM),e.push(t.envMapMaxLod),e.push(t.envMapSize),e.push(t.mapUv),e.push(t.alphaMapUv),e.push(t.lightMapUv),e.push(t.aoMapUv),e.push(t.bumpMapUv),e.push(t.normalMapUv),e.push(t.displacementMapUv),e.push(t.emissiveMapUv),e.push(t.metalnessMapUv),e.push(t.roughnessMapUv),e.push(t.anisotropyMapUv),e.push(t.clearcoatMapUv),e.push(t.clearcoatNormalMapUv),e.push(t.clearcoatRoughnessMapUv),e.push(t.diffuseRoughnessMapUv),e.push(t.iridescenceMapUv),e.push(t.iridescenceThicknessMapUv),e.push(t.sheenColorMapUv),e.push(t.sheenRoughnessMapUv),e.push(t.specularMapUv),e.push(t.specularColorMapUv),e.push(t.specularIntensityMapUv),e.push(t.transmissionMapUv),e.push(t.thicknessMapUv),e.push(t.combine),e.push(t.fogExp2),e.push(t.sizeAttenuation),e.push(t.morphTargetsCount),e.push(t.numSunLights),e.push(t.numDirLights),e.push(t.numPointLights),e.push(t.numSpotLights),e.push(t.numSpotLightMaps),e.push(t.numHemiLights),e.push(t.numRectAreaLights),e.push(t.numSunLightShadows),e.push(t.numDirLightShadows),e.push(t.numPointLightShadows),e.push(t.numSpotLightShadows),e.push(t.numSpotLightShadowsWithMaps),e.push(t.numLightProbes),e.push(t.numLightProbeGrids),e.push(t.shadowMapType),e.push(t.toneMapping),e.push(t.numClippingPlanes),e.push(t.numClipIntersection),e.push(t.depthPacking)}function _(e,t){o.disableAll(),t.instancing&&o.enable(0),t.instancingColor&&o.enable(1),t.instancingMorph&&o.enable(2),t.matcap&&o.enable(3),t.envMap&&o.enable(4),t.normalMapObjectSpace&&o.enable(5),t.normalMapTangentSpace&&o.enable(6),t.clearcoat&&o.enable(7),t.iridescence&&o.enable(8),t.alphaTest&&o.enable(9),t.vertexColors&&o.enable(10),t.vertexAlphas&&o.enable(11),t.vertexUv1s&&o.enable(12),t.vertexUv2s&&o.enable(13),t.vertexUv3s&&o.enable(14),t.vertexTangents&&o.enable(15),t.anisotropy&&o.enable(16),t.alphaHash&&o.enable(17),t.batching&&o.enable(18),t.dispersion&&o.enable(19),t.retroreflection&&o.enable(24),t.diffuseRoughness&&o.enable(25),t.batchingColor&&o.enable(20),t.gradientMap&&o.enable(21),t.packedNormalMap&&o.enable(22),t.vertexNormals&&o.enable(23),e.push(o.mask),o.disableAll(),t.fog&&o.enable(0),t.useFog&&o.enable(1),t.flatShading&&o.enable(2),t.logarithmicDepthBuffer&&o.enable(3),t.reversedDepthBuffer&&o.enable(4),t.skinning&&o.enable(5),t.morphTargets&&o.enable(6),t.morphNormals&&o.enable(7),t.morphColors&&o.enable(8),t.premultipliedAlpha&&o.enable(9),t.shadowMapEnabled&&o.enable(10),t.doubleSided&&o.enable(11),t.flipSided&&o.enable(12),t.useDepthPacking&&o.enable(13),t.dithering&&o.enable(14),t.transmission&&o.enable(15),t.sheen&&o.enable(16),t.opaque&&o.enable(17),t.pointsUvs&&o.enable(18),t.decodeVideoTexture&&o.enable(19),t.decodeVideoTextureEmissive&&o.enable(20),t.alphaToCoverage&&o.enable(21),t.numLightProbeGrids>0&&o.enable(22),t.hasPositionAttribute&&o.enable(23),e.push(o.mask)}function v(e){let t=f[e.type],n;if(t){let e=fo[t];n=Ii.clone(e.uniforms)}else n=e.uniforms;return n}function y(t,n){let r=u.get(n);return r===void 0?(r=new Nc(e,n,t,i),l.push(r),u.set(n,r)):++r.usedTimes,r}function b(e){if(--e.usedTimes===0){let t=l.indexOf(e);l[t]=l[l.length-1],l.pop(),u.delete(e.cacheKey),e.destroy()}}function x(e){s.remove(e)}function S(){s.dispose()}return{getParameters:m,getProgramCacheKey:h,getUniforms:v,acquireProgram:y,releaseProgram:b,releaseShaderCache:x,programs:l,dispose:S}}function zc(){let e=new WeakMap;function t(t){return e.has(t)}function n(t){let n=e.get(t);return n===void 0&&(n={},e.set(t,n)),n}function r(t){e.delete(t)}function i(t,n,r){e.get(t)[n]=r}function a(){e=new WeakMap}return{has:t,get:n,remove:r,update:i,dispose:a}}function Bc(e,t){return e.groupOrder===t.groupOrder?e.renderOrder===t.renderOrder?e.material.id===t.material.id?e.materialVariant===t.materialVariant?e.z===t.z?e.id-t.id:e.z-t.z:e.materialVariant-t.materialVariant:e.material.id-t.material.id:e.renderOrder-t.renderOrder:e.groupOrder-t.groupOrder}function Vc(e,t){return e.groupOrder===t.groupOrder?e.renderOrder===t.renderOrder?e.z===t.z?e.id-t.id:t.z-e.z:e.renderOrder-t.renderOrder:e.groupOrder-t.groupOrder}function Hc(){let e=[],t=0,n=[],r=[],i=[];function a(){t=0,n.length=0,r.length=0,i.length=0}function o(e){let t=0;return e.isInstancedMesh&&(t+=2),e.isSkinnedMesh&&(t+=1),t}function s(n,r,i,a,s,c){let l=e[t];return l===void 0?(l={id:n.id,object:n,geometry:r,material:i,materialVariant:o(n),groupOrder:a,renderOrder:n.renderOrder,z:s,group:c},e[t]=l):(l.id=n.id,l.object=n,l.geometry=r,l.material=i,l.materialVariant=o(n),l.groupOrder=a,l.renderOrder=n.renderOrder,l.z=s,l.group=c),t++,l}function c(e,t,a,o,c,l,u){u.reversedDepth===!0&&(c=-c);let d=s(e,t,a,o,c,l);a.transmission>0?r.push(d):a.transparent===!0?i.push(d):n.push(d)}function l(e,t,a,o,c,l){let u=s(e,t,a,o,c,l);a.transmission>0?r.unshift(u):a.transparent===!0?i.unshift(u):n.unshift(u)}function u(e,t){n.length>1&&n.sort(e||Bc),r.length>1&&r.sort(t||Vc),i.length>1&&i.sort(t||Vc)}function d(){for(let n=t,r=e.length;n<r;n++){let t=e[n];if(t.id===null)break;t.id=null,t.object=null,t.geometry=null,t.material=null,t.group=null}}return{opaque:n,transmissive:r,transparent:i,init:a,push:c,unshift:l,finish:d,sort:u}}function Uc(){let e=new WeakMap;function t(t,n){let r=e.get(t),i;return r===void 0?(i=new Hc,e.set(t,[i])):n>=r.length?(i=new Hc,r.push(i)):i=r[n],i}function n(){e=new WeakMap}return{get:t,dispose:n}}function Wc(){let e={};return{get:function(t){if(e[t.id]!==void 0)return e[t.id];let n;switch(t.type){case`SunLight`:case`DirectionalLight`:n={direction:new W,color:new q};break;case`SpotLight`:n={position:new W,direction:new W,color:new q,distance:0,coneCos:0,penumbraCos:0,decay:0};break;case`PointLight`:n={position:new W,color:new q,distance:0,decay:0};break;case`HemisphereLight`:n={direction:new W,skyColor:new q,groundColor:new q};break;case`RectAreaLight`:n={color:new q,position:new W,halfWidth:new W,halfHeight:new W}}return e[t.id]=n,n}}}function Gc(){let e={};return{get:function(t){if(e[t.id]!==void 0)return e[t.id];let n;switch(t.type){case`SunLight`:case`DirectionalLight`:case`SpotLight`:n={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new U};break;case`PointLight`:n={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new U,shadowCameraNear:1,shadowCameraFar:1e3}}return e[t.id]=n,n}}}var Kc=0;function qc(e,t){return(t.castShadow?2:0)-(e.castShadow?2:0)+ +!!t.map-!!e.map}function Jc(e){let t=new Wc,n=Gc(),r={version:0,hash:{sunLength:-1,directionalLength:-1,pointLength:-1,spotLength:-1,rectAreaLength:-1,hemiLength:-1,numSunShadows:-1,numDirectionalShadows:-1,numPointShadows:-1,numSpotShadows:-1,numSpotMaps:-1,numLightProbes:-1},ambient:[0,0,0],probe:[],sun:[],sunShadow:[],sunShadowMap:[],sunShadowMatrix:[],sunShadowCascade:[],directional:[],directionalShadow:[],directionalShadowMap:[],directionalShadowMatrix:[],spot:[],spotLightMap:[],spotShadow:[],spotShadowMap:[],spotLightMatrix:[],rectArea:[],rectAreaLTC1:null,rectAreaLTC2:null,point:[],pointShadow:[],pointShadowMap:[],pointShadowMatrix:[],hemi:[],numSpotLightShadowsWithMaps:0,numLightProbes:0};for(let e=0;e<9;e++)r.probe.push(new W);let i=new W,a=new rt,o=new rt;function s(i){let a=0,o=0,s=0;for(let e=0;e<9;e++)r.probe[e].set(0,0,0);let c=0,l=0,u=0,d=0,f=0,p=0,m=0,h=0,g=0,_=0,v=0,y=0,b=0,x=0;i.sort(qc);for(let e=0,S=i.length;e<S;e++){let S=i[e],C=S.color,w=S.intensity,T=S.distance,E=null;if(S.shadow&&S.shadow.map&&(E=S.shadow.map.texture.format===1030?S.shadow.map.texture:S.shadow.map.depthTexture||S.shadow.map.texture),S.isAmbientLight)a+=C.r*w,o+=C.g*w,s+=C.b*w;else if(S.isLightProbe){for(let e=0;e<9;e++)r.probe[e].addScaledVector(S.sh.coefficients[e],w);x++}else if(S.isSunLight){let e=t.get(S);if(e.color.copy(S.color).multiplyScalar(S.intensity),S.castShadow){let e=S.shadow,t=n.get(S);t.shadowIntensity=e.intensity,t.shadowBias=e.bias,t.shadowNormalBias=e.normalBias,t.shadowRadius=e.radius,t.shadowMapSize.copy(e.mapSize).multiply(e.getFrameExtents()),r.sunShadow[l]=t,r.sunShadowMap[l]=E;let i=e.getViewportCount();for(let t=0;t<i;t++)r.sunShadowMatrix[u+t]=e.getMatrix(t),r.sunShadowCascade[u+t]=e._cascadeData[t];u+=i,l++}r.sun[c]=e,c++}else if(S.isDirectionalLight){let e=t.get(S);if(e.color.copy(S.color).multiplyScalar(S.intensity),S.castShadow){let e=S.shadow,t=n.get(S);t.shadowIntensity=e.intensity,t.shadowBias=e.bias,t.shadowNormalBias=e.normalBias,t.shadowRadius=e.radius,t.shadowMapSize=e.mapSize,r.directionalShadow[d]=t,r.directionalShadowMap[d]=E,r.directionalShadowMatrix[d]=S.shadow.matrix,g++}r.directional[d]=e,d++}else if(S.isSpotLight){let e=t.get(S);e.position.setFromMatrixPosition(S.matrixWorld),e.color.copy(C).multiplyScalar(w),e.distance=T,e.coneCos=Math.cos(S.angle),e.penumbraCos=Math.cos(S.angle*(1-S.penumbra)),e.decay=S.decay,r.spot[p]=e;let i=S.shadow;if(S.map&&(r.spotLightMap[y]=S.map,y++,i.updateMatrices(S),S.castShadow&&b++),r.spotLightMatrix[p]=i.matrix,S.castShadow){let e=n.get(S);e.shadowIntensity=i.intensity,e.shadowBias=i.bias,e.shadowNormalBias=i.normalBias,e.shadowRadius=i.radius,e.shadowMapSize=i.mapSize,r.spotShadow[p]=e,r.spotShadowMap[p]=E,v++}p++}else if(S.isRectAreaLight){let e=t.get(S);e.color.copy(C).multiplyScalar(w),e.halfWidth.set(S.width*.5,0,0),e.halfHeight.set(0,S.height*.5,0),r.rectArea[m]=e,m++}else if(S.isPointLight){let e=t.get(S);if(e.color.copy(S.color).multiplyScalar(S.intensity),e.distance=S.distance,e.decay=S.decay,S.castShadow){let e=S.shadow,t=n.get(S);t.shadowIntensity=e.intensity,t.shadowBias=e.bias,t.shadowNormalBias=e.normalBias,t.shadowRadius=e.radius,t.shadowMapSize=e.mapSize,t.shadowCameraNear=e.camera.near,t.shadowCameraFar=e.camera.far,r.pointShadow[f]=t,r.pointShadowMap[f]=E,r.pointShadowMatrix[f]=S.shadow.matrix,_++}r.point[f]=e,f++}else if(S.isHemisphereLight){let e=t.get(S);e.skyColor.copy(S.color).multiplyScalar(w),e.groundColor.copy(S.groundColor).multiplyScalar(w),r.hemi[h]=e,h++}}m>0&&(e.has(`OES_texture_float_linear`)===!0?(r.rectAreaLTC1=Q.LTC_FLOAT_1,r.rectAreaLTC2=Q.LTC_FLOAT_2):(r.rectAreaLTC1=Q.LTC_HALF_1,r.rectAreaLTC2=Q.LTC_HALF_2)),r.ambient[0]=a,r.ambient[1]=o,r.ambient[2]=s;let S=r.hash;(S.sunLength!==c||S.directionalLength!==d||S.pointLength!==f||S.spotLength!==p||S.rectAreaLength!==m||S.hemiLength!==h||S.numSunShadows!==l||S.numDirectionalShadows!==g||S.numPointShadows!==_||S.numSpotShadows!==v||S.numSpotMaps!==y||S.numLightProbes!==x)&&(r.sun.length=c,r.directional.length=d,r.spot.length=p,r.rectArea.length=m,r.point.length=f,r.hemi.length=h,r.sunShadow.length=l,r.sunShadowMap.length=l,r.sunShadowMatrix.length=u,r.sunShadowCascade.length=u,r.directionalShadow.length=g,r.directionalShadowMap.length=g,r.directionalShadowMatrix.length=g,r.pointShadow.length=_,r.pointShadowMap.length=_,r.pointShadowMatrix.length=_,r.spotShadow.length=v,r.spotShadowMap.length=v,r.spotLightMatrix.length=v+y-b,r.spotLightMap.length=y,r.numSpotLightShadowsWithMaps=b,r.numLightProbes=x,S.sunLength=c,S.directionalLength=d,S.pointLength=f,S.spotLength=p,S.rectAreaLength=m,S.hemiLength=h,S.numSunShadows=l,S.numDirectionalShadows=g,S.numPointShadows=_,S.numSpotShadows=v,S.numSpotMaps=y,S.numLightProbes=x,r.version=Kc++)}function c(e,t){let n=0,s=0,c=0,l=0,u=0,d=0,f=t.matrixWorldInverse;for(let t=0,p=e.length;t<p;t++){let p=e[t];if(p.isSunLight){let e=r.sun[n];e.direction.setFromMatrixPosition(p.matrixWorld),e.direction.transformDirection(f),n++}else if(p.isDirectionalLight){let e=r.directional[s];e.direction.setFromMatrixPosition(p.matrixWorld),i.setFromMatrixPosition(p.target.matrixWorld),e.direction.sub(i),e.direction.transformDirection(f),s++}else if(p.isSpotLight){let e=r.spot[l];e.position.setFromMatrixPosition(p.matrixWorld),e.position.applyMatrix4(f),e.direction.setFromMatrixPosition(p.matrixWorld),i.setFromMatrixPosition(p.target.matrixWorld),e.direction.sub(i),e.direction.transformDirection(f),l++}else if(p.isRectAreaLight){let e=r.rectArea[u];e.position.setFromMatrixPosition(p.matrixWorld),e.position.applyMatrix4(f),o.identity(),a.copy(p.matrixWorld),a.premultiply(f),o.extractRotation(a),e.halfWidth.set(p.width*.5,0,0),e.halfHeight.set(0,p.height*.5,0),e.halfWidth.applyMatrix4(o),e.halfHeight.applyMatrix4(o),u++}else if(p.isPointLight){let e=r.point[c];e.position.setFromMatrixPosition(p.matrixWorld),e.position.applyMatrix4(f),c++}else if(p.isHemisphereLight){let e=r.hemi[d];e.direction.setFromMatrixPosition(p.matrixWorld),e.direction.transformDirection(f),d++}}}return{setup:s,setupView:c,state:r}}function Yc(e){let t=new Jc(e),n=[],r=[],i=[];function a(e){u.camera=e,n.length=0,r.length=0,i.length=0}function o(e){e.isLightProbeGrid?i.push(e):n.push(e)}function s(e){r.push(e)}function c(){t.setup(n),i.sort((e,t)=>e.priority-t.priority||e.id-t.id)}function l(e){t.setupView(n,e)}let u={lightsArray:n,shadowsArray:r,lightProbeGridArray:i,camera:null,lights:t,transmissionRenderTarget:{},textureUnits:0};return{init:a,state:u,setupLights:c,setupLightsView:l,pushLight:o,pushShadow:s}}function Xc(e){let t=new WeakMap;function n(n,r=0){let i=t.get(n),a;return i===void 0?(a=new Yc(e),t.set(n,[a])):r>=i.length?(a=new Yc(e),i.push(a)):a=i[r],a}function r(){t=new WeakMap}return{get:n,dispose:r}}var Zc=`void main() {
	gl_Position = vec4( position, 1.0 );
}`,Qc=`uniform sampler2D shadow_pass;
uniform vec2 resolution;
uniform float radius;
void main() {
	const float samples = float( VSM_SAMPLES );
	float mean = 0.0;
	float squared_mean = 0.0;
	float uvStride = samples <= 1.0 ? 0.0 : 2.0 / ( samples - 1.0 );
	float uvStart = samples <= 1.0 ? 0.0 : - 1.0;
	for ( float i = 0.0; i < samples; i ++ ) {
		float uvOffset = uvStart + i * uvStride;
		#ifdef HORIZONTAL_PASS
			vec2 distribution = texture2D( shadow_pass, ( gl_FragCoord.xy + vec2( uvOffset, 0.0 ) * radius ) / resolution ).rg;
			mean += distribution.x;
			squared_mean += distribution.y * distribution.y + distribution.x * distribution.x;
		#else
			float depth = texture2D( shadow_pass, ( gl_FragCoord.xy + vec2( 0.0, uvOffset ) * radius ) / resolution ).r;
			mean += depth;
			squared_mean += depth * depth;
		#endif
	}
	mean = mean / samples;
	squared_mean = squared_mean / samples;
	float std_dev = sqrt( max( 0.0, squared_mean - mean * mean ) );
	gl_FragColor = vec4( mean, std_dev, 0.0, 1.0 );
}`,$c=[new W(1,0,0),new W(-1,0,0),new W(0,1,0),new W(0,-1,0),new W(0,0,1),new W(0,0,-1)],el=[new W(0,-1,0),new W(0,-1,0),new W(0,0,1),new W(0,0,-1),new W(0,-1,0),new W(0,-1,0)],tl=new rt,nl=new W,rl=new W;function il(e,t,n){let a=new Rr,o=new U,s=new U,d=new Qe,f=new Ui,p=new Wi,m={},g=n.maxTextureSize,_={0:1,1:0,2:2},v=new zi({defines:{VSM_SAMPLES:8},uniforms:{shadow_pass:{value:null},resolution:{value:new U},radius:{value:4}},vertexShader:Zc,fragmentShader:Qc}),b=v.clone();b.defines.HORIZONTAL_PASS=1;let x=new Pn;x.setAttribute(`position`,new yn(new Float32Array([-1,-1,.5,3,-1,.5,-1,3,.5]),3));let S=new Y(x,v),C=this;this.enabled=!1,this.autoUpdate=!0,this.needsUpdate=!1,this.type=1;let w=this.type;this.render=function(t,n,f){if(C.enabled===!1||C.autoUpdate===!1&&C.needsUpdate===!1||t.length===0)return;this.type===2&&(L(`WebGLShadowMap: PCFSoftShadowMap has been removed. Using PCFShadowMap instead.`),this.type=1);let p=e.getRenderTarget(),m=e.getActiveCubeFace(),_=e.getActiveMipmapLevel(),v=e.state;v.setBlending(0),v.buffers.depth.getReversed()===!0?v.buffers.color.setClear(0,0,0,0):v.buffers.color.setClear(1,1,1,1),v.buffers.depth.setTest(!0),v.setScissorTest(!1);let b=w!==this.type;b&&n.traverse(function(e){e.material&&(Array.isArray(e.material)?e.material.forEach(e=>e.needsUpdate=!0):e.material.needsUpdate=!0)});for(let p=0,m=t.length;p<m;p++){let m=t[p],_=m.shadow;if(_===void 0){L(`WebGLShadowMap:`,m,`has no shadow.`);continue}if(_.autoUpdate===!1&&_.needsUpdate===!1)continue;o.copy(_.mapSize);let x=_.getFrameExtents();o.multiply(x),s.copy(_.mapSize),(o.x>g||o.y>g)&&(o.x>g&&(s.x=Math.floor(g/x.x),o.x=s.x*x.x,_.mapSize.x=s.x),o.y>g&&(s.y=Math.floor(g/x.y),o.y=s.y*x.y,_.mapSize.y=s.y));let S=e.state.buffers.depth.getReversed();if(_.camera._reversedDepth=S,_.map===null||b===!0){if(_.map!==null&&(_.map.depthTexture!==null&&(_.map.depthTexture.dispose(),_.map.depthTexture=null),_.map.dispose()),this.type===3){if(m.isPointLight){L(`WebGLShadowMap: VSM shadow maps are not supported for PointLights. Use PCF or BasicShadowMap instead.`);continue}_.map=new et(o.x,o.y,{format:y,type:u,minFilter:i,magFilter:i,generateMipmaps:!1}),_.map.texture.name=m.name+`.shadowMap`,_.map.depthTexture=new li(o.x,o.y,l),_.map.depthTexture.name=m.name+`.shadowMapDepth`,_.map.depthTexture.format=h,_.map.depthTexture.compareFunction=null,_.map.depthTexture.minFilter=r,_.map.depthTexture.magFilter=r}else m.isPointLight?(_.map=new xo(o.x),_.map.depthTexture=new ui(o.x,c)):(_.map=new et(o.x,o.y),_.map.depthTexture=new li(o.x,o.y,c)),_.map.depthTexture.name=m.name+`.shadowMap`,_.map.depthTexture.format=h,this.type===1?(_.map.depthTexture.compareFunction=S?518:515,_.map.depthTexture.minFilter=i,_.map.depthTexture.magFilter=i):(_.map.depthTexture.compareFunction=null,_.map.depthTexture.minFilter=r,_.map.depthTexture.magFilter=r);_.camera.updateProjectionMatrix()}_.map.isWebGLCubeRenderTarget!==!0&&(_.map.width!==o.x||_.map.height!==o.y)&&_.map.setSize(o.x,o.y);let C=_.map.isWebGLCubeRenderTarget?6:_.getViewportCount();m.isPointLight!==!0&&_.updateMatrices(m,f);let w=_.camera.layers.mask&0xfffffffe?_.camera.layers:f.layers;for(let t=0;t<C;t++){let r=_.getCamera(t);if(m.isPointLight){let e=_.camera,n=_.matrix,r=m.distance||e.far;r!==e.far&&(e.far=r,e.updateProjectionMatrix()),nl.setFromMatrixPosition(m.matrixWorld),e.position.copy(nl),rl.copy(e.position),rl.add($c[t]),e.up.copy(el[t]),e.lookAt(rl),e.updateMatrixWorld(),n.makeTranslation(-nl.x,-nl.y,-nl.z),tl.multiplyMatrices(e.projectionMatrix,e.matrixWorldInverse),_._frustum.setFromProjectionMatrix(tl,e.coordinateSystem,e.reversedDepth)}if(_.map.isWebGLCubeRenderTarget)e.setRenderTarget(_.map,t),e.clear();else{t===0&&(e.setRenderTarget(_.map),e.clear());let n=_.getViewport(t);d.set(s.x*n.x,s.y*n.y,s.x*n.z,s.y*n.w),v.viewport(d)}a=_.getFrustum(t),D(n,f,r,m,w,this.type)}_.isPointLightShadow!==!0&&this.type===3&&T(_,f),_.needsUpdate=!1}w=this.type,C.needsUpdate=!1,e.setRenderTarget(p,m,_)};function T(n,r){let i=t.update(S);v.defines.VSM_SAMPLES!==n.blurSamples&&(v.defines.VSM_SAMPLES=n.blurSamples,b.defines.VSM_SAMPLES=n.blurSamples,v.needsUpdate=!0,b.needsUpdate=!0),n.mapPass===null?n.mapPass=new et(o.x,o.y,{format:y,type:u}):(n.mapPass.width!==n.map.width||n.mapPass.height!==n.map.height)&&n.mapPass.setSize(n.map.width,n.map.height),v.uniforms.shadow_pass.value=n.map.depthTexture,v.uniforms.resolution.value.set(n.map.width,n.map.height),v.uniforms.radius.value=n.radius,e.setRenderTarget(n.mapPass),e.clear(),e.renderBufferDirect(r,null,i,v,S,null),b.uniforms.shadow_pass.value=n.mapPass.texture,b.uniforms.resolution.value.set(n.map.width,n.map.height),b.uniforms.radius.value=n.radius,e.setRenderTarget(n.map),e.clear(),e.renderBufferDirect(r,null,i,b,S,null)}function E(t,n,r,i){let a=null,o=r.isPointLight===!0?t.customDistanceMaterial:t.customDepthMaterial;if(o!==void 0)a=o;else if(a=r.isPointLight===!0?p:f,e.localClippingEnabled&&n.clipShadows===!0&&Array.isArray(n.clippingPlanes)&&n.clippingPlanes.length!==0||n.displacementMap&&n.displacementScale!==0||n.alphaMap&&n.alphaTest>0||n.map&&n.alphaTest>0||n.alphaToCoverage===!0){let e=a.uuid,t=n.uuid,r=m[e];r===void 0&&(r={},m[e]=r);let i=r[t];i===void 0&&(i=a.clone(),r[t]=i,n.addEventListener(`dispose`,O)),a=i}if(a.visible=n.visible,a.wireframe=n.wireframe,i===3?a.side=n.shadowSide===null?n.side:n.shadowSide:a.side=n.shadowSide===null?_[n.side]:n.shadowSide,a.alphaMap=n.alphaMap,a.alphaTest=n.alphaToCoverage===!0?.5:n.alphaTest,a.map=n.map,a.clipShadows=n.clipShadows,a.clippingPlanes=n.clippingPlanes,a.clipIntersection=n.clipIntersection,a.displacementMap=n.displacementMap,a.displacementScale=n.displacementScale,a.displacementBias=n.displacementBias,a.wireframeLinewidth=n.wireframeLinewidth,a.linewidth=n.linewidth,r.isPointLight===!0&&a.isMeshDistanceMaterial===!0){let t=e.properties.get(a);t.light=r}return a}function D(n,r,i,o,s,c){if(n.visible===!1)return;if(n.layers.test(s)&&(n.isMesh||n.isLine||n.isPoints)&&(n.castShadow||n.receiveShadow&&c===3)&&(!n.frustumCulled||n.intersectsFrustum(a))){n.modelViewMatrix.multiplyMatrices(i.matrixWorldInverse,n.matrixWorld);let a=t.update(n),s=n.material;if(Array.isArray(s)){let t=a.groups;for(let l=0,u=t.length;l<u;l++){let u=t[l],d=s[u.materialIndex];if(d&&d.visible){let t=E(n,d,o,c);n.onBeforeShadow(e,n,r,i,a,t,u),e.renderBufferDirect(i,null,a,t,n,u),n.onAfterShadow(e,n,r,i,a,t,u)}}}else if(s.visible){let t=E(n,s,o,c);n.onBeforeShadow(e,n,r,i,a,t,null),e.renderBufferDirect(i,null,a,t,n,null),n.onAfterShadow(e,n,r,i,a,t,null)}}let l=n.children;for(let e=0,t=l.length;e<t;e++)D(l[e],r,i,o,s,c)}function O(e){e.target.removeEventListener(`dispose`,O);for(let t in m){let n=m[t],r=e.target.uuid;r in n&&(n[r].dispose(),delete n[r])}}}function al(e,t){function n(){let t=!1,n=new Qe,r=null,i=new Qe(0,0,0,0);return{setMask:function(n){r!==n&&!t&&(e.colorMask(n,n,n,n),r=n)},setLocked:function(e){t=e},setClear:function(t,r,a,o,s){s===!0&&(t*=o,r*=o,a*=o),n.set(t,r,a,o),i.equals(n)===!1&&(e.clearColor(t,r,a,o),i.copy(n))},reset:function(){t=!1,r=null,i.set(-1,0,0,0)}}}function r(){let n=!1,r=!1,i=null,a=null,o=null;return{setReversed:function(e){if(r!==e){let n=t.get(`EXT_clip_control`);e?n.clipControlEXT(n.LOWER_LEFT_EXT,n.ZERO_TO_ONE_EXT):n.clipControlEXT(n.LOWER_LEFT_EXT,n.NEGATIVE_ONE_TO_ONE_EXT),r=e;let i=o;o=null,this.setClear(i)}},getReversed:function(){return r},setTest:function(t){t?L(e.DEPTH_TEST):z(e.DEPTH_TEST)},setMask:function(t){i!==t&&!n&&(e.depthMask(t),i=t)},setFunc:function(t){if(r&&(t=ce[t]),a!==t){switch(t){case 0:e.depthFunc(e.NEVER);break;case 1:e.depthFunc(e.ALWAYS);break;case 2:e.depthFunc(e.LESS);break;case 3:e.depthFunc(e.LEQUAL);break;case 4:e.depthFunc(e.EQUAL);break;case 5:e.depthFunc(e.GEQUAL);break;case 6:e.depthFunc(e.GREATER);break;case 7:e.depthFunc(e.NOTEQUAL);break;default:e.depthFunc(e.LEQUAL)}a=t}},setLocked:function(e){n=e},setClear:function(t){o!==t&&(o=t,r&&(t=1-t),e.clearDepth(t))},reset:function(){n=!1,i=null,a=null,o=null,r=!1}}}function i(){let t=!1,n=null,r=null,i=null,a=null,o=null,s=null,c=null,l=null;return{setTest:function(n){t||(n?L(e.STENCIL_TEST):z(e.STENCIL_TEST))},setMask:function(r){n!==r&&!t&&(e.stencilMask(r),n=r)},setFunc:function(t,n,o){(r!==t||i!==n||a!==o)&&(e.stencilFunc(t,n,o),r=t,i=n,a=o)},setOp:function(t,n,r){(o!==t||s!==n||c!==r)&&(e.stencilOp(t,n,r),o=t,s=n,c=r)},setLocked:function(e){t=e},setClear:function(t){l!==t&&(e.clearStencil(t),l=t)},reset:function(){t=!1,n=null,r=null,i=null,a=null,o=null,s=null,c=null,l=null}}}let a=new n,o=new r,s=new i,c={},l=new WeakMap,u={},d={},f={},p=new WeakMap,m=[],h=null,g=!1,_=null,v=null,y=null,b=null,x=null,S=null,C=null,w=new q(0,0,0),T=0,E=!1,D=null,O=null,k=null,A=null,j=null,M=e.getParameter(e.MAX_COMBINED_TEXTURE_IMAGE_UNITS),N=!1,P=0,ee=e.getParameter(e.VERSION);ee.indexOf(`WebGL`)===-1?ee.indexOf(`OpenGL ES`)!==-1&&(P=parseFloat(/^OpenGL ES (\d)/.exec(ee)[1]),N=P>=2):(P=parseFloat(/^WebGL (\d)/.exec(ee)[1]),N=P>=1);let te=null,ne={},F=e.getParameter(e.SCISSOR_BOX),re=e.getParameter(e.VIEWPORT),ie=new Qe().fromArray(F),ae=new Qe().fromArray(re);function oe(t,n,r,i){let a=new Uint8Array(4),o=e.createTexture();e.bindTexture(t,o),e.texParameteri(t,e.TEXTURE_MIN_FILTER,e.NEAREST),e.texParameteri(t,e.TEXTURE_MAG_FILTER,e.NEAREST);for(let o=0;o<r;o++)t===e.TEXTURE_3D||t===e.TEXTURE_2D_ARRAY?e.texImage3D(n,0,e.RGBA,1,1,i,0,e.RGBA,e.UNSIGNED_BYTE,a):e.texImage2D(n+o,0,e.RGBA,1,1,0,e.RGBA,e.UNSIGNED_BYTE,a);return o}let I={};I[e.TEXTURE_2D]=oe(e.TEXTURE_2D,e.TEXTURE_2D,1),I[e.TEXTURE_CUBE_MAP]=oe(e.TEXTURE_CUBE_MAP,e.TEXTURE_CUBE_MAP_POSITIVE_X,6),I[e.TEXTURE_2D_ARRAY]=oe(e.TEXTURE_2D_ARRAY,e.TEXTURE_2D_ARRAY,1,1),I[e.TEXTURE_3D]=oe(e.TEXTURE_3D,e.TEXTURE_3D,1,1),a.setClear(0,0,0,1),o.setClear(1),s.setClear(0),L(e.DEPTH_TEST),o.setFunc(3),V(!1),me(1),L(e.CULL_FACE),fe(0);function L(t){u[t]!==!0&&(e.enable(t),u[t]=!0)}function z(t){u[t]!==!1&&(e.disable(t),u[t]=!1)}function se(t,n){return f[t]!==n&&(e.bindFramebuffer(t,n),f[t]=n,t===e.DRAW_FRAMEBUFFER&&(f[e.FRAMEBUFFER]=n),t===e.FRAMEBUFFER&&(f[e.DRAW_FRAMEBUFFER]=n),!0)}function B(t,n){let r=m,i=!1;if(t){r=p.get(n),r===void 0&&(r=[],p.set(n,r));let a=t.textures;if(r.length!==a.length||r[0]!==e.COLOR_ATTACHMENT0){for(let t=0,n=a.length;t<n;t++)r[t]=e.COLOR_ATTACHMENT0+t;r.length=a.length,i=!0}}else r[0]!==e.BACK&&(r[0]=e.BACK,i=!0);i&&e.drawBuffers(r)}function le(t){return h!==t&&(e.useProgram(t),h=t,!0)}let ue={100:e.FUNC_ADD,101:e.FUNC_SUBTRACT,102:e.FUNC_REVERSE_SUBTRACT};ue[103]=e.MIN,ue[104]=e.MAX;let de={200:e.ZERO,201:e.ONE,202:e.SRC_COLOR,204:e.SRC_ALPHA,210:e.SRC_ALPHA_SATURATE,208:e.DST_COLOR,206:e.DST_ALPHA,203:e.ONE_MINUS_SRC_COLOR,205:e.ONE_MINUS_SRC_ALPHA,209:e.ONE_MINUS_DST_COLOR,207:e.ONE_MINUS_DST_ALPHA,211:e.CONSTANT_COLOR,212:e.ONE_MINUS_CONSTANT_COLOR,213:e.CONSTANT_ALPHA,214:e.ONE_MINUS_CONSTANT_ALPHA};function fe(t,n,r,i,a,o,s,c,l,u){if(t===0)g===!0&&(z(e.BLEND),g=!1);else if(g===!1&&(L(e.BLEND),g=!0),t!==5){if(t!==_||u!==E){if((v!==100||x!==100)&&(e.blendEquation(e.FUNC_ADD),v=100,x=100),u)switch(t){case 1:e.blendFuncSeparate(e.ONE,e.ONE_MINUS_SRC_ALPHA,e.ONE,e.ONE_MINUS_SRC_ALPHA);break;case 2:e.blendFunc(e.ONE,e.ONE);break;case 3:e.blendFuncSeparate(e.ZERO,e.ONE_MINUS_SRC_COLOR,e.ZERO,e.ONE);break;case 4:e.blendFuncSeparate(e.DST_COLOR,e.ONE_MINUS_SRC_ALPHA,e.ZERO,e.ONE);break;default:R(`WebGLState: Invalid blending: `,t)}else switch(t){case 1:e.blendFuncSeparate(e.SRC_ALPHA,e.ONE_MINUS_SRC_ALPHA,e.ONE,e.ONE_MINUS_SRC_ALPHA);break;case 2:e.blendFuncSeparate(e.SRC_ALPHA,e.ONE,e.ONE,e.ONE);break;case 3:R(`WebGLState: SubtractiveBlending requires material.premultipliedAlpha = true`);break;case 4:R(`WebGLState: MultiplyBlending requires material.premultipliedAlpha = true`);break;default:R(`WebGLState: Invalid blending: `,t)}y=null,b=null,S=null,C=null,w.set(0,0,0),T=0,_=t,E=u}}else a||=n,o||=r,s||=i,(n!==v||a!==x)&&(e.blendEquationSeparate(ue[n],ue[a]),v=n,x=a),(r!==y||i!==b||o!==S||s!==C)&&(e.blendFuncSeparate(de[r],de[i],de[o],de[s]),y=r,b=i,S=o,C=s),(c.equals(w)===!1||l!==T)&&(e.blendColor(c.r,c.g,c.b,l),w.copy(c),T=l),_=t,E=!1}function pe(t,n){t.side===2?z(e.CULL_FACE):L(e.CULL_FACE);let r=t.side===1;n&&(r=!r),V(r),t.blending===1&&t.transparent===!1?fe(0):fe(t.blending,t.blendEquation,t.blendSrc,t.blendDst,t.blendEquationAlpha,t.blendSrcAlpha,t.blendDstAlpha,t.blendColor,t.blendAlpha,t.premultipliedAlpha),o.setFunc(t.depthFunc),o.setTest(t.depthTest),o.setMask(t.depthWrite),a.setMask(t.colorWrite);let i=t.stencilWrite;s.setTest(i),i&&(s.setMask(t.stencilWriteMask),s.setFunc(t.stencilFunc,t.stencilRef,t.stencilFuncMask),s.setOp(t.stencilFail,t.stencilZFail,t.stencilZPass)),ge(t.polygonOffset,t.polygonOffsetFactor,t.polygonOffsetUnits),t.alphaToCoverage===!0?L(e.SAMPLE_ALPHA_TO_COVERAGE):z(e.SAMPLE_ALPHA_TO_COVERAGE)}function V(t){D!==t&&(t?e.frontFace(e.CW):e.frontFace(e.CCW),D=t)}function me(t){t===0?z(e.CULL_FACE):(L(e.CULL_FACE),t!==O&&(t===1?e.cullFace(e.BACK):t===2?e.cullFace(e.FRONT):e.cullFace(e.FRONT_AND_BACK))),O=t}function he(t){t!==k&&(N&&e.lineWidth(t),k=t)}function ge(t,n,r){t?(L(e.POLYGON_OFFSET_FILL),(A!==n||j!==r)&&(A=n,j=r,o.getReversed()&&(n=-n,r=-r),e.polygonOffset(n,r))):z(e.POLYGON_OFFSET_FILL)}function _e(t){t?L(e.SCISSOR_TEST):z(e.SCISSOR_TEST)}function ve(t){t===void 0&&(t=e.TEXTURE0+M-1),te!==t&&(e.activeTexture(t),te=t)}function ye(t,n,r){r===void 0&&(r=te===null?e.TEXTURE0+M-1:te);let i=ne[r];i===void 0&&(i={type:void 0,texture:void 0},ne[r]=i),(i.type!==t||i.texture!==n)&&(te!==r&&(e.activeTexture(r),te=r),e.bindTexture(t,n||I[t]),i.type=t,i.texture=n)}function be(){let t=ne[te];t!==void 0&&t.type!==void 0&&(e.bindTexture(t.type,null),t.type=void 0,t.texture=void 0)}function xe(){try{e.compressedTexImage2D(...arguments)}catch(e){R(`WebGLState:`,e)}}function Se(){try{e.compressedTexImage3D(...arguments)}catch(e){R(`WebGLState:`,e)}}function Ce(){try{e.texSubImage2D(...arguments)}catch(e){R(`WebGLState:`,e)}}function we(){try{e.texSubImage3D(...arguments)}catch(e){R(`WebGLState:`,e)}}function Te(){try{e.compressedTexSubImage2D(...arguments)}catch(e){R(`WebGLState:`,e)}}function Ee(){try{e.compressedTexSubImage3D(...arguments)}catch(e){R(`WebGLState:`,e)}}function De(){try{e.texStorage2D(...arguments)}catch(e){R(`WebGLState:`,e)}}function Oe(){try{e.texStorage3D(...arguments)}catch(e){R(`WebGLState:`,e)}}function ke(){try{e.texImage2D(...arguments)}catch(e){R(`WebGLState:`,e)}}function Ae(){try{e.texImage3D(...arguments)}catch(e){R(`WebGLState:`,e)}}function je(t){return d[t]===void 0?e.getParameter(t):d[t]}function Me(t,n){d[t]!==n&&(e.pixelStorei(t,n),d[t]=n)}function Ne(t){ie.equals(t)===!1&&(e.scissor(t.x,t.y,t.z,t.w),ie.copy(t))}function Pe(t){ae.equals(t)===!1&&(e.viewport(t.x,t.y,t.z,t.w),ae.copy(t))}function H(t,n){let r=l.get(n);r===void 0&&(r=new WeakMap,l.set(n,r));let i=r.get(t);i===void 0&&(i=e.getUniformBlockIndex(n,t.name),e.uniformBlockBinding(n,i,i),r.set(t,i))}function U(t,n,r){let i=l.get(n).get(t);c[i]!==r&&(e.bindBufferBase(e.UNIFORM_BUFFER,i,r),c[i]=r)}function Fe(){e.disable(e.BLEND),e.disable(e.CULL_FACE),e.disable(e.DEPTH_TEST),e.disable(e.POLYGON_OFFSET_FILL),e.disable(e.SCISSOR_TEST),e.disable(e.STENCIL_TEST),e.disable(e.SAMPLE_ALPHA_TO_COVERAGE),e.blendEquation(e.FUNC_ADD),e.blendFunc(e.ONE,e.ZERO),e.blendFuncSeparate(e.ONE,e.ZERO,e.ONE,e.ZERO),e.blendColor(0,0,0,0),e.colorMask(!0,!0,!0,!0),e.clearColor(0,0,0,0),e.depthMask(!0),e.depthFunc(e.LESS),o.setReversed(!1),e.clearDepth(1),e.stencilMask(0xffffffff),e.stencilFunc(e.ALWAYS,0,0xffffffff),e.stencilOp(e.KEEP,e.KEEP,e.KEEP),e.clearStencil(0),e.cullFace(e.BACK),e.frontFace(e.CCW),e.polygonOffset(0,0),e.activeTexture(e.TEXTURE0),e.bindFramebuffer(e.FRAMEBUFFER,null),e.bindFramebuffer(e.DRAW_FRAMEBUFFER,null),e.bindFramebuffer(e.READ_FRAMEBUFFER,null),e.useProgram(null),e.lineWidth(1),e.scissor(0,0,e.canvas.width,e.canvas.height),e.viewport(0,0,e.canvas.width,e.canvas.height),e.pixelStorei(e.PACK_ALIGNMENT,4),e.pixelStorei(e.UNPACK_ALIGNMENT,4),e.pixelStorei(e.UNPACK_FLIP_Y_WEBGL,!1),e.pixelStorei(e.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!1),e.pixelStorei(e.UNPACK_COLORSPACE_CONVERSION_WEBGL,e.BROWSER_DEFAULT_WEBGL),e.pixelStorei(e.PACK_ROW_LENGTH,0),e.pixelStorei(e.PACK_SKIP_PIXELS,0),e.pixelStorei(e.PACK_SKIP_ROWS,0),e.pixelStorei(e.UNPACK_ROW_LENGTH,0),e.pixelStorei(e.UNPACK_IMAGE_HEIGHT,0),e.pixelStorei(e.UNPACK_SKIP_PIXELS,0),e.pixelStorei(e.UNPACK_SKIP_ROWS,0),e.pixelStorei(e.UNPACK_SKIP_IMAGES,0),u={},d={},te=null,ne={},f={},c={},p=new WeakMap,m=[],h=null,g=!1,_=null,v=null,y=null,b=null,x=null,S=null,C=null,w=new q(0,0,0),T=0,E=!1,D=null,O=null,k=null,A=null,j=null,ie.set(0,0,e.canvas.width,e.canvas.height),ae.set(0,0,e.canvas.width,e.canvas.height),a.reset(),o.reset(),s.reset()}return{buffers:{color:a,depth:o,stencil:s},enable:L,disable:z,bindFramebuffer:se,drawBuffers:B,useProgram:le,setBlending:fe,setMaterial:pe,setFlipSided:V,setCullFace:me,setLineWidth:he,setPolygonOffset:ge,setScissorTest:_e,activeTexture:ve,bindTexture:ye,unbindTexture:be,compressedTexImage2D:xe,compressedTexImage3D:Se,texImage2D:ke,texImage3D:Ae,pixelStorei:Me,getParameter:je,updateUBOMapping:H,uniformBlockBinding:U,texStorage2D:De,texStorage3D:Oe,texSubImage2D:Ce,texSubImage3D:we,compressedTexSubImage2D:Te,compressedTexSubImage3D:Ee,scissor:Ne,viewport:Pe,reset:Fe}}function ol(o,s,c,l,u,d,f){let p=s.has(`WEBGL_multisampled_render_to_texture`)?s.get(`WEBGL_multisampled_render_to_texture`):null,m=typeof navigator>`u`?!1:/OculusBrowser/g.test(navigator.userAgent),h=new U,_=new WeakMap,v=new Set,y,b=new WeakMap,x=new Set,S=new FinalizationRegistry(e=>x.delete(e)),C=!1;try{C=typeof OffscreenCanvas<`u`&&new OffscreenCanvas(1,1).getContext(`2d`)!==null}catch{}function w(e,t){return C?new OffscreenCanvas(e,t):re(`canvas`)}function T(e,t,n){let r=1,i=Te(e);if((i.width>n||i.height>n)&&(r=n/Math.max(i.width,i.height)),r<1){if(typeof HTMLImageElement<`u`&&e instanceof HTMLImageElement||typeof HTMLCanvasElement<`u`&&e instanceof HTMLCanvasElement||typeof ImageBitmap<`u`&&e instanceof ImageBitmap||typeof VideoFrame<`u`&&e instanceof VideoFrame){let n=Math.floor(r*i.width),a=Math.floor(r*i.height);y===void 0&&(y=w(n,a));let o=t?w(n,a):y;return o.width=n,o.height=a,o.getContext(`2d`).drawImage(e,0,0,n,a),L(`WebGLRenderer: Texture has been resized from (`+i.width+`x`+i.height+`) to (`+n+`x`+a+`).`),o}return`data`in e&&L(`WebGLRenderer: Image in DataTexture is too big (`+i.width+`x`+i.height+`).`),e}return e}function E(e){return e.generateMipmaps}function D(e){o.generateMipmap(e)}function O(e){return e.isWebGLCubeRenderTarget?o.TEXTURE_CUBE_MAP:e.isWebGL3DRenderTarget?o.TEXTURE_3D:e.isWebGLArrayRenderTarget||e.isCompressedArrayTexture?o.TEXTURE_2D_ARRAY:o.TEXTURE_2D}function k(e,t,n,r,i,a=!1){if(e!==null){if(o[e]!==void 0)return o[e];L(`WebGLRenderer: Attempt to use non-existing WebGL internal format '`+e+`'`)}let c;r&&(c=s.get(`EXT_texture_norm16`),c||L(`WebGLRenderer: Unable to use normalized textures without EXT_texture_norm16 extension`));let l=t;if(t===o.RED&&(n===o.FLOAT&&(l=o.R32F),n===o.HALF_FLOAT&&(l=o.R16F),n===o.UNSIGNED_BYTE&&(l=o.R8),n===o.UNSIGNED_SHORT&&c&&(l=c.R16_EXT),n===o.SHORT&&c&&(l=c.R16_SNORM_EXT)),t===o.RED_INTEGER&&(n===o.UNSIGNED_BYTE&&(l=o.R8UI),n===o.UNSIGNED_SHORT&&(l=o.R16UI),n===o.UNSIGNED_INT&&(l=o.R32UI),n===o.BYTE&&(l=o.R8I),n===o.SHORT&&(l=o.R16I),n===o.INT&&(l=o.R32I)),t===o.RG&&(n===o.FLOAT&&(l=o.RG32F),n===o.HALF_FLOAT&&(l=o.RG16F),n===o.UNSIGNED_BYTE&&(l=o.RG8),n===o.UNSIGNED_SHORT&&c&&(l=c.RG16_EXT),n===o.SHORT&&c&&(l=c.RG16_SNORM_EXT)),t===o.RG_INTEGER&&(n===o.UNSIGNED_BYTE&&(l=o.RG8UI),n===o.UNSIGNED_SHORT&&(l=o.RG16UI),n===o.UNSIGNED_INT&&(l=o.RG32UI),n===o.BYTE&&(l=o.RG8I),n===o.SHORT&&(l=o.RG16I),n===o.INT&&(l=o.RG32I)),t===o.RGB_INTEGER&&(n===o.UNSIGNED_BYTE&&(l=o.RGB8UI),n===o.UNSIGNED_SHORT&&(l=o.RGB16UI),n===o.UNSIGNED_INT&&(l=o.RGB32UI),n===o.BYTE&&(l=o.RGB8I),n===o.SHORT&&(l=o.RGB16I),n===o.INT&&(l=o.RGB32I)),t===o.RGBA_INTEGER&&(n===o.UNSIGNED_BYTE&&(l=o.RGBA8UI),n===o.UNSIGNED_SHORT&&(l=o.RGBA16UI),n===o.UNSIGNED_INT&&(l=o.RGBA32UI),n===o.BYTE&&(l=o.RGBA8I),n===o.SHORT&&(l=o.RGBA16I),n===o.INT&&(l=o.RGBA32I)),t===o.RGB&&(n===o.UNSIGNED_SHORT&&c&&(l=c.RGB16_EXT),n===o.SHORT&&c&&(l=c.RGB16_SNORM_EXT),n===o.UNSIGNED_INT_5_9_9_9_REV&&(l=o.RGB9_E5),n===o.UNSIGNED_INT_10F_11F_11F_REV&&(l=o.R11F_G11F_B10F)),t===o.RGBA){let e=a?j:He.getTransfer(i);n===o.FLOAT&&(l=o.RGBA32F),n===o.HALF_FLOAT&&(l=o.RGBA16F),n===o.UNSIGNED_BYTE&&(l=e===`srgb`?o.SRGB8_ALPHA8:o.RGBA8),n===o.UNSIGNED_SHORT&&c&&(l=c.RGBA16_EXT),n===o.SHORT&&c&&(l=c.RGBA16_SNORM_EXT),n===o.UNSIGNED_SHORT_4_4_4_4&&(l=o.RGBA4),n===o.UNSIGNED_SHORT_5_5_5_1&&(l=o.RGB5_A1)}return(l===o.R16F||l===o.R32F||l===o.RG16F||l===o.RG32F||l===o.RGBA16F||l===o.RGBA32F)&&s.get(`EXT_color_buffer_float`),l}function A(e,t){let n;return e?t===null||t===1014||t===1020?n=o.DEPTH24_STENCIL8:t===1015?n=o.DEPTH32F_STENCIL8:t===1012&&(n=o.DEPTH24_STENCIL8,L(`DepthTexture: 16 bit depth attachment is not supported with stencil. Using 24-bit attachment.`)):t===null||t===1014||t===1020?n=o.DEPTH_COMPONENT24:t===1015?n=o.DEPTH_COMPONENT32F:t===1012&&(n=o.DEPTH_COMPONENT16),n}function M(e,t){return E(e)===!0||e.isFramebufferTexture&&e.minFilter!==1003&&e.minFilter!==1006?Math.log2(Math.max(t.width,t.height))+1:e.mipmaps.length>0?e.mipmaps.length:e.isCompressedTexture&&Array.isArray(e.image)?t.mipmaps.length:1}function N(e){let t=new WeakRef(e);l.get(e).__ref=t,x.add(t),S.register(e,t,t)}function P(e){let t=l.get(e).__ref;t!==void 0&&(x.delete(t),S.unregister(t))}function ee(e){ne(e.target)}function te(e){F(e.target)}function ne(e){e.removeEventListener(`dispose`,ee),P(e),ie(e),e.isVideoTexture&&_.delete(e),e.isHTMLTexture&&v.delete(e)}function F(e){e.removeEventListener(`dispose`,te),P(e),oe(e)}function ie(e){let t=l.get(e);if(t.__webglInit===void 0)return;let n=e.source,r=b.get(n);if(r){let i=r[t.__cacheKey];i.usedTimes--,i.usedTimes===0&&ae(e),Object.keys(r).length===0&&b.delete(n)}l.remove(e)}function ae(e){let t=l.get(e);o.deleteTexture(t.__webglTexture);let n=e.source,r=b.get(n);delete r[t.__cacheKey],f.memory.textures--}function oe(e){let t=l.get(e);t.__depthDisposeCallback&&t.__depthDisposeCallback();let n=e.depthTexture;if(n&&n.renderTarget===e&&ne(n),e.isWebGLCubeRenderTarget)for(let e=0;e<6;e++){if(Array.isArray(t.__webglFramebuffer[e]))for(let n=0;n<t.__webglFramebuffer[e].length;n++)o.deleteFramebuffer(t.__webglFramebuffer[e][n]);else o.deleteFramebuffer(t.__webglFramebuffer[e]);t.__webglDepthbuffer&&o.deleteRenderbuffer(t.__webglDepthbuffer[e])}else{if(Array.isArray(t.__webglFramebuffer))for(let e=0;e<t.__webglFramebuffer.length;e++)o.deleteFramebuffer(t.__webglFramebuffer[e]);else o.deleteFramebuffer(t.__webglFramebuffer);if(t.__webglDepthbuffer&&o.deleteRenderbuffer(t.__webglDepthbuffer),t.__webglMultisampledFramebuffer&&o.deleteFramebuffer(t.__webglMultisampledFramebuffer),t.__webglColorRenderbuffer)for(let e=0;e<t.__webglColorRenderbuffer.length;e++)t.__webglColorRenderbuffer[e]&&o.deleteRenderbuffer(t.__webglColorRenderbuffer[e]);t.__webglDepthRenderbuffer&&o.deleteRenderbuffer(t.__webglDepthRenderbuffer)}let r=e.textures;for(let e=0,t=r.length;e<t;e++){let t=l.get(r[e]);t.__webglTexture&&(o.deleteTexture(t.__webglTexture),f.memory.textures--),l.remove(r[e])}l.remove(e)}let I=0;function z(e){let t=[];return t.push(e.wrapS),t.push(e.wrapT),t.push(e.wrapR||0),t.push(e.magFilter),t.push(e.minFilter),t.push(e.anisotropy),t.push(e.internalFormat),t.push(e.format),t.push(e.type),t.push(e.generateMipmaps),t.push(e.mipmapsAutoUpdate),t.push(e.premultiplyAlpha),t.push(e.flipY),t.push(e.unpackAlignment),t.push(e.colorSpace),t.join()}function se(e,t){let n=l.get(e);if(e.isVideoTexture&&Ce(e),e.isRenderTargetTexture===!1&&e.isExternalTexture!==!0&&e.version>0&&n.__version!==e.version){let r=e.image;if(r===null)L(`WebGLRenderer: Texture marked for update but no image data found.`);else if(r.complete===!1)L(`WebGLRenderer: Texture marked for update but image is incomplete`);else{me(n,e,t);return}}else e.isExternalTexture&&(n.__webglTexture=e.sourceTexture?e.sourceTexture:null);c.bindTexture(o.TEXTURE_2D,n.__webglTexture,o.TEXTURE0+t)}function ce(e,t){let n=l.get(e);e.version>0&&n.__version!==e.version?he(n,e,t):c.bindTexture(o.TEXTURE_CUBE_MAP,n.__webglTexture,o.TEXTURE0+t)}let B={[e]:o.REPEAT,[t]:o.CLAMP_TO_EDGE,[n]:o.MIRRORED_REPEAT},le={[r]:o.NEAREST,1004:o.NEAREST_MIPMAP_NEAREST,1005:o.NEAREST_MIPMAP_LINEAR,[i]:o.LINEAR,1007:o.LINEAR_MIPMAP_NEAREST,[a]:o.LINEAR_MIPMAP_LINEAR},ue={512:o.NEVER,519:o.ALWAYS,513:o.LESS,515:o.LEQUAL,514:o.EQUAL,518:o.GEQUAL,516:o.GREATER,517:o.NOTEQUAL};function de(e,t){if(t.type===1015&&s.has(`OES_texture_float_linear`)===!1&&(t.magFilter===1006||t.magFilter===1007||t.magFilter===1005||t.magFilter===1008||t.minFilter===1006||t.minFilter===1007||t.minFilter===1005||t.minFilter===1008)&&L(`WebGLRenderer: Unable to use linear filtering with floating point textures. OES_texture_float_linear not supported on this device.`),o.texParameteri(e,o.TEXTURE_WRAP_S,B[t.wrapS]),o.texParameteri(e,o.TEXTURE_WRAP_T,B[t.wrapT]),(e===o.TEXTURE_3D||e===o.TEXTURE_2D_ARRAY)&&o.texParameteri(e,o.TEXTURE_WRAP_R,B[t.wrapR]),o.texParameteri(e,o.TEXTURE_MAG_FILTER,le[t.magFilter]),o.texParameteri(e,o.TEXTURE_MIN_FILTER,le[t.minFilter]),t.compareFunction&&(o.texParameteri(e,o.TEXTURE_COMPARE_MODE,o.COMPARE_REF_TO_TEXTURE),o.texParameteri(e,o.TEXTURE_COMPARE_FUNC,ue[t.compareFunction])),s.has(`EXT_texture_filter_anisotropic`)===!0){if(t.magFilter===1003||t.minFilter!==1005&&t.minFilter!==1008||t.type===1015&&s.has(`OES_texture_float_linear`)===!1)return;if(t.anisotropy>1||l.get(t).__currentAnisotropy){let n=s.get(`EXT_texture_filter_anisotropic`);o.texParameterf(e,n.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(t.anisotropy,u.getMaxAnisotropy())),l.get(t).__currentAnisotropy=t.anisotropy}}}function fe(e,t){let n=!1;e.__webglInit===void 0&&(e.__webglInit=!0,t.addEventListener(`dispose`,ee),N(t));let r=t.source,i=b.get(r);i===void 0&&(i={},b.set(r,i));let a=z(t);if(a!==e.__cacheKey){i[a]===void 0&&(i[a]={texture:o.createTexture(),usedTimes:0},f.memory.textures++,n=!0),i[a].usedTimes++;let r=i[e.__cacheKey];r!==void 0&&(i[e.__cacheKey].usedTimes--,r.usedTimes===0&&ae(t)),e.__cacheKey=a,e.__webglTexture=i[a].texture}return n}function pe(e,t,n){return Math.floor(Math.floor(e/n)/t)}function V(e,t,n,r){let i=e.updateRanges;if(i.length===0)c.texSubImage2D(o.TEXTURE_2D,0,0,0,t.width,t.height,n,r,t.data);else{i.sort((e,t)=>e.start-t.start);let a=0;for(let e=1;e<i.length;e++){let n=i[a],r=i[e],o=n.start+n.count,s=pe(r.start,t.width,4),c=pe(n.start,t.width,4);r.start<=o+1&&s===c&&pe(r.start+r.count-1,t.width,4)===s?n.count=Math.max(n.count,r.start+r.count-n.start):(++a,i[a]=r)}i.length=a+1;let s=c.getParameter(o.UNPACK_ROW_LENGTH),l=c.getParameter(o.UNPACK_SKIP_PIXELS),u=c.getParameter(o.UNPACK_SKIP_ROWS);c.pixelStorei(o.UNPACK_ROW_LENGTH,t.width);for(let e=0,a=i.length;e<a;e++){let a=i[e],s=Math.floor(a.start/4),l=Math.ceil(a.count/4),u=s%t.width,d=Math.floor(s/t.width),f=l;c.pixelStorei(o.UNPACK_SKIP_PIXELS,u),c.pixelStorei(o.UNPACK_SKIP_ROWS,d),c.texSubImage2D(o.TEXTURE_2D,0,u,d,f,1,n,r,t.data)}e.clearUpdateRanges(),c.pixelStorei(o.UNPACK_ROW_LENGTH,s),c.pixelStorei(o.UNPACK_SKIP_PIXELS,l),c.pixelStorei(o.UNPACK_SKIP_ROWS,u)}}function me(e,t,n){let r=o.TEXTURE_2D;(t.isDataArrayTexture||t.isCompressedArrayTexture)&&(r=o.TEXTURE_2D_ARRAY),t.isData3DTexture&&(r=o.TEXTURE_3D);let i=fe(e,t),a=t.source;c.bindTexture(r,e.__webglTexture,o.TEXTURE0+n);let s=l.get(a);if(a.version!==s.__version||i===!0){if(c.activeTexture(o.TEXTURE0+n),!(typeof ImageBitmap<`u`&&t.image instanceof ImageBitmap)){let e=He.getPrimaries(He.workingColorSpace),n=t.colorSpace===``?null:He.getPrimaries(t.colorSpace),r=t.colorSpace===``||e===n?o.NONE:o.BROWSER_DEFAULT_WEBGL;c.pixelStorei(o.UNPACK_FLIP_Y_WEBGL,t.flipY),c.pixelStorei(o.UNPACK_PREMULTIPLY_ALPHA_WEBGL,t.premultiplyAlpha),c.pixelStorei(o.UNPACK_COLORSPACE_CONVERSION_WEBGL,r)}c.pixelStorei(o.UNPACK_ALIGNMENT,t.unpackAlignment);let e=T(t.image,!1,u.maxTextureSize);e=we(t,e);let l=d.convert(t.format,t.colorSpace),f=d.convert(t.type),p=k(t.internalFormat,l,f,t.normalized,t.colorSpace,t.isVideoTexture);de(r,t);let m,h=t.mipmaps,_=t.isVideoTexture!==!0,y=s.__version===void 0||i===!0,b=a.dataReady,x=M(t,e);if(t.isDepthTexture)p=A(t.format===g,t.type),y&&(_?c.texStorage2D(o.TEXTURE_2D,1,p,e.width,e.height):c.texImage2D(o.TEXTURE_2D,0,p,e.width,e.height,0,l,f,null));else if(t.isDataTexture){if(h.length>0){_&&y&&c.texStorage2D(o.TEXTURE_2D,x,p,h[0].width,h[0].height);for(let e=0,t=h.length;e<t;e++)m=h[e],_?b&&c.texSubImage2D(o.TEXTURE_2D,e,0,0,m.width,m.height,l,f,m.data):c.texImage2D(o.TEXTURE_2D,e,p,m.width,m.height,0,l,f,m.data);t.generateMipmaps=!1}else _?(y&&c.texStorage2D(o.TEXTURE_2D,x,p,e.width,e.height),b&&V(t,e,l,f)):c.texImage2D(o.TEXTURE_2D,0,p,e.width,e.height,0,l,f,e.data)}else if(t.isCompressedTexture){if(t.isCompressedArrayTexture){_&&y&&c.texStorage3D(o.TEXTURE_2D_ARRAY,x,p,h[0].width,h[0].height,e.depth);for(let n=0,r=h.length;n<r;n++)if(m=h[n],t.format!==1023){if(l!==null){if(_){if(b){if(t.layerUpdates.size>0){let e=oo(m.width,m.height,t.format,t.type);for(let r of t.layerUpdates){let t=m.data.subarray(r*e/m.data.BYTES_PER_ELEMENT,(r+1)*e/m.data.BYTES_PER_ELEMENT);c.compressedTexSubImage3D(o.TEXTURE_2D_ARRAY,n,0,0,r,m.width,m.height,1,l,t)}}else c.compressedTexSubImage3D(o.TEXTURE_2D_ARRAY,n,0,0,0,m.width,m.height,e.depth,l,m.data)}}else c.compressedTexImage3D(o.TEXTURE_2D_ARRAY,n,p,m.width,m.height,e.depth,0,m.data,0,0)}else L(`WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()`)}else _?b&&c.texSubImage3D(o.TEXTURE_2D_ARRAY,n,0,0,0,m.width,m.height,e.depth,l,f,m.data):c.texImage3D(o.TEXTURE_2D_ARRAY,n,p,m.width,m.height,e.depth,0,l,f,m.data);t.layerUpdates.size>0&&t.clearLayerUpdates()}else{_&&y&&c.texStorage2D(o.TEXTURE_2D,x,p,h[0].width,h[0].height);for(let e=0,n=h.length;e<n;e++)m=h[e],t.format===1023?_?b&&c.texSubImage2D(o.TEXTURE_2D,e,0,0,m.width,m.height,l,f,m.data):c.texImage2D(o.TEXTURE_2D,e,p,m.width,m.height,0,l,f,m.data):l===null?L(`WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()`):_?b&&c.compressedTexSubImage2D(o.TEXTURE_2D,e,0,0,m.width,m.height,l,m.data):c.compressedTexImage2D(o.TEXTURE_2D,e,p,m.width,m.height,0,m.data)}}else if(t.isDataArrayTexture){if(_){if(y&&c.texStorage3D(o.TEXTURE_2D_ARRAY,x,p,e.width,e.height,e.depth),b){if(t.layerUpdates.size>0){let n=oo(e.width,e.height,t.format,t.type);for(let r of t.layerUpdates){let t=e.data.subarray(r*n/e.data.BYTES_PER_ELEMENT,(r+1)*n/e.data.BYTES_PER_ELEMENT);c.texSubImage3D(o.TEXTURE_2D_ARRAY,0,0,0,r,e.width,e.height,1,l,f,t)}t.clearLayerUpdates()}else c.texSubImage3D(o.TEXTURE_2D_ARRAY,0,0,0,0,e.width,e.height,e.depth,l,f,e.data)}}else c.texImage3D(o.TEXTURE_2D_ARRAY,0,p,e.width,e.height,e.depth,0,l,f,e.data)}else if(t.isData3DTexture)_?(y&&c.texStorage3D(o.TEXTURE_3D,x,p,e.width,e.height,e.depth),b&&c.texSubImage3D(o.TEXTURE_3D,0,0,0,0,e.width,e.height,e.depth,l,f,e.data)):c.texImage3D(o.TEXTURE_3D,0,p,e.width,e.height,e.depth,0,l,f,e.data);else if(t.isFramebufferTexture){if(y){if(_)c.texStorage2D(o.TEXTURE_2D,x,p,e.width,e.height);else{let t=e.width,n=e.height;for(let e=0;e<x;e++)c.texImage2D(o.TEXTURE_2D,e,p,t,n,0,l,f,null),t>>=1,n>>=1}}}else if(t.isHTMLTexture){if(`texElementImage2D`in o){let n=o.canvas;if(n.hasAttribute(`layoutsubtree`)||n.setAttribute(`layoutsubtree`,`true`),e.parentNode!==n){n.appendChild(e),v.add(t),n.onpaint=e=>{let t=e.changedElements;for(let e of v)t.includes(e.image)&&(e.needsUpdate=!0)},n.requestPaint();return}if(o.texElementImage2D.length===3)o.texElementImage2D(o.TEXTURE_2D,o.RGBA8,e);else{let t=o.RGBA,n=o.RGBA,r=o.UNSIGNED_BYTE;o.texElementImage2D(o.TEXTURE_2D,0,t,n,r,e)}o.texParameteri(o.TEXTURE_2D,o.TEXTURE_MIN_FILTER,o.LINEAR),o.texParameteri(o.TEXTURE_2D,o.TEXTURE_WRAP_S,o.CLAMP_TO_EDGE),o.texParameteri(o.TEXTURE_2D,o.TEXTURE_WRAP_T,o.CLAMP_TO_EDGE)}}else if(h.length>0){if(_&&y){let e=Te(h[0]);c.texStorage2D(o.TEXTURE_2D,x,p,e.width,e.height)}for(let e=0,t=h.length;e<t;e++)m=h[e],_?b&&c.texSubImage2D(o.TEXTURE_2D,e,0,0,l,f,m):c.texImage2D(o.TEXTURE_2D,e,p,l,f,m);t.generateMipmaps=!1}else if(_){if(y){let t=Te(e);c.texStorage2D(o.TEXTURE_2D,x,p,t.width,t.height)}b&&c.texSubImage2D(o.TEXTURE_2D,0,0,0,l,f,e)}else c.texImage2D(o.TEXTURE_2D,0,p,l,f,e);E(t)&&t.mipmapsAutoUpdate===!0&&D(r),s.__version=a.version,t.onUpdate&&t.onUpdate(t)}e.__version=t.version}function he(e,t,n){if(t.image.length!==6)return;let r=fe(e,t),i=t.source;c.bindTexture(o.TEXTURE_CUBE_MAP,e.__webglTexture,o.TEXTURE0+n);let a=l.get(i);if(i.version!==a.__version||r===!0){c.activeTexture(o.TEXTURE0+n);let e=He.getPrimaries(He.workingColorSpace),s=t.colorSpace===``?null:He.getPrimaries(t.colorSpace),l=t.colorSpace===``||e===s?o.NONE:o.BROWSER_DEFAULT_WEBGL;c.pixelStorei(o.UNPACK_FLIP_Y_WEBGL,t.flipY),c.pixelStorei(o.UNPACK_PREMULTIPLY_ALPHA_WEBGL,t.premultiplyAlpha),c.pixelStorei(o.UNPACK_ALIGNMENT,t.unpackAlignment),c.pixelStorei(o.UNPACK_COLORSPACE_CONVERSION_WEBGL,l);let f=t.isCompressedTexture||t.image[0].isCompressedTexture,p=t.image[0]&&t.image[0].isDataTexture,m=[];for(let e=0;e<6;e++)!f&&!p?m[e]=T(t.image[e],!0,u.maxCubemapSize):m[e]=p?t.image[e].image:t.image[e],m[e]=we(t,m[e]);let h=m[0],_=d.convert(t.format,t.colorSpace),v=d.convert(t.type),y=k(t.internalFormat,_,v,t.normalized,t.colorSpace),b=t.isVideoTexture!==!0,x=a.__version===void 0||r===!0,S=i.dataReady,C=M(t,h);de(o.TEXTURE_CUBE_MAP,t);let w;if(t.isDepthTexture){if(y=A(t.format===g,t.type),x){if(b)c.texStorage2D(o.TEXTURE_CUBE_MAP,1,y,h.width,h.height);else for(let e=0;e<6;e++)c.texImage2D(o.TEXTURE_CUBE_MAP_POSITIVE_X+e,0,y,h.width,h.height,0,_,v,null)}}else if(f){b&&x&&c.texStorage2D(o.TEXTURE_CUBE_MAP,C,y,h.width,h.height);for(let e=0;e<6;e++){w=m[e].mipmaps;for(let n=0;n<w.length;n++){let r=w[n];t.format===1023?b?S&&c.texSubImage2D(o.TEXTURE_CUBE_MAP_POSITIVE_X+e,n,0,0,r.width,r.height,_,v,r.data):c.texImage2D(o.TEXTURE_CUBE_MAP_POSITIVE_X+e,n,y,r.width,r.height,0,_,v,r.data):_===null?L(`WebGLRenderer: Attempt to load unsupported compressed texture format in .setTextureCube()`):b?S&&c.compressedTexSubImage2D(o.TEXTURE_CUBE_MAP_POSITIVE_X+e,n,0,0,r.width,r.height,_,r.data):c.compressedTexImage2D(o.TEXTURE_CUBE_MAP_POSITIVE_X+e,n,y,r.width,r.height,0,r.data)}}}else{if(w=t.mipmaps,b&&x){w.length>0&&C++;let e=Te(m[0]);c.texStorage2D(o.TEXTURE_CUBE_MAP,C,y,e.width,e.height)}for(let e=0;e<6;e++)if(p){b?S&&c.texSubImage2D(o.TEXTURE_CUBE_MAP_POSITIVE_X+e,0,0,0,m[e].width,m[e].height,_,v,m[e].data):c.texImage2D(o.TEXTURE_CUBE_MAP_POSITIVE_X+e,0,y,m[e].width,m[e].height,0,_,v,m[e].data);for(let t=0;t<w.length;t++){let n=w[t].image[e].image;b?S&&c.texSubImage2D(o.TEXTURE_CUBE_MAP_POSITIVE_X+e,t+1,0,0,n.width,n.height,_,v,n.data):c.texImage2D(o.TEXTURE_CUBE_MAP_POSITIVE_X+e,t+1,y,n.width,n.height,0,_,v,n.data)}}else{b?S&&c.texSubImage2D(o.TEXTURE_CUBE_MAP_POSITIVE_X+e,0,0,0,_,v,m[e]):c.texImage2D(o.TEXTURE_CUBE_MAP_POSITIVE_X+e,0,y,_,v,m[e]);for(let t=0;t<w.length;t++){let n=w[t];b?S&&c.texSubImage2D(o.TEXTURE_CUBE_MAP_POSITIVE_X+e,t+1,0,0,_,v,n.image[e]):c.texImage2D(o.TEXTURE_CUBE_MAP_POSITIVE_X+e,t+1,y,_,v,n.image[e])}}}E(t)&&t.mipmapsAutoUpdate===!0&&D(o.TEXTURE_CUBE_MAP),a.__version=i.version,t.onUpdate&&t.onUpdate(t)}e.__version=t.version}function ge(e,t,n,r,i,a){let s=d.convert(n.format,n.colorSpace),u=d.convert(n.type),f=k(n.internalFormat,s,u,n.normalized,n.colorSpace),m=l.get(t),h=l.get(n);if(h.__renderTarget=t,!m.__hasExternalTextures){let e=Math.max(1,t.width>>a),n=Math.max(1,t.height>>a);i===o.TEXTURE_3D||i===o.TEXTURE_2D_ARRAY?c.texImage3D(i,a,f,e,n,t.depth,0,s,u,null):c.texImage2D(i,a,f,e,n,0,s,u,null)}c.bindFramebuffer(o.FRAMEBUFFER,e),Se(t)?p.framebufferTexture2DMultisampleEXT(o.FRAMEBUFFER,r,i,h.__webglTexture,0,xe(t)):(i===o.TEXTURE_2D||i>=o.TEXTURE_CUBE_MAP_POSITIVE_X&&i<=o.TEXTURE_CUBE_MAP_NEGATIVE_Z)&&o.framebufferTexture2D(o.FRAMEBUFFER,r,i,h.__webglTexture,a),c.bindFramebuffer(o.FRAMEBUFFER,null)}function _e(e,t,n){if(o.bindRenderbuffer(o.RENDERBUFFER,e),t.depthBuffer){let r=t.depthTexture,i=r&&r.isDepthTexture?r.type:null,a=A(t.stencilBuffer,i),s=t.stencilBuffer?o.DEPTH_STENCIL_ATTACHMENT:o.DEPTH_ATTACHMENT;Se(t)?p.renderbufferStorageMultisampleEXT(o.RENDERBUFFER,xe(t),a,t.width,t.height):n?o.renderbufferStorageMultisample(o.RENDERBUFFER,xe(t),a,t.width,t.height):o.renderbufferStorage(o.RENDERBUFFER,a,t.width,t.height),o.framebufferRenderbuffer(o.FRAMEBUFFER,s,o.RENDERBUFFER,e)}else{let e=t.textures;for(let r=0;r<e.length;r++){let i=e[r],a=d.convert(i.format,i.colorSpace),s=d.convert(i.type),c=k(i.internalFormat,a,s,i.normalized,i.colorSpace);Se(t)?p.renderbufferStorageMultisampleEXT(o.RENDERBUFFER,xe(t),c,t.width,t.height):n?o.renderbufferStorageMultisample(o.RENDERBUFFER,xe(t),c,t.width,t.height):o.renderbufferStorage(o.RENDERBUFFER,c,t.width,t.height)}}o.bindRenderbuffer(o.RENDERBUFFER,null)}function ve(e,t,n){let r=t.isWebGLCubeRenderTarget===!0;if(c.bindFramebuffer(o.FRAMEBUFFER,e),!(t.depthTexture&&t.depthTexture.isDepthTexture))throw Error(`THREE.WebGLTextures: renderTarget.depthTexture must be an instance of THREE.DepthTexture.`);let i=l.get(t.depthTexture);i.__renderTarget=t;let a=r?t.depthTexture.image[0]:t.depthTexture.image;i.__webglTexture&&a.width===t.width&&a.height===t.height||(a.width=t.width,a.height=t.height,t.depthTexture.needsUpdate=!0),r?ce(t.depthTexture,0):se(t.depthTexture,0);let s=i.__webglTexture,u=xe(t),d=r?o.TEXTURE_CUBE_MAP_POSITIVE_X+n:o.TEXTURE_2D,f=t.depthTexture.format===1027?o.DEPTH_STENCIL_ATTACHMENT:o.DEPTH_ATTACHMENT;if(t.depthTexture.format===1026)Se(t)?p.framebufferTexture2DMultisampleEXT(o.FRAMEBUFFER,f,d,s,0,u):o.framebufferTexture2D(o.FRAMEBUFFER,f,d,s,0);else if(t.depthTexture.format===1027)Se(t)?p.framebufferTexture2DMultisampleEXT(o.FRAMEBUFFER,f,d,s,0,u):o.framebufferTexture2D(o.FRAMEBUFFER,f,d,s,0);else throw Error(`THREE.WebGLTextures: Unknown depthTexture format.`)}function ye(e){let t=l.get(e),n=e.isWebGLCubeRenderTarget===!0;if(t.__boundDepthTexture!==e.depthTexture){let n=e.depthTexture;if(t.__depthDisposeCallback&&t.__depthDisposeCallback(),n){let e=()=>{delete t.__boundDepthTexture,delete t.__depthDisposeCallback,n.removeEventListener(`dispose`,e)};n.addEventListener(`dispose`,e),t.__depthDisposeCallback=e}t.__boundDepthTexture=n}if(e.depthTexture&&!t.__autoAllocateDepthBuffer){if(n)for(let n=0;n<6;n++)ve(t.__webglFramebuffer[n],e,n);else e.texture.mipmaps.length>0?ve(t.__webglFramebuffer[0],e,0):ve(t.__webglFramebuffer,e,0)}else if(n){t.__webglDepthbuffer=[];for(let n=0;n<6;n++)if(c.bindFramebuffer(o.FRAMEBUFFER,t.__webglFramebuffer[n]),t.__webglDepthbuffer[n]===void 0)t.__webglDepthbuffer[n]=o.createRenderbuffer(),_e(t.__webglDepthbuffer[n],e,!1);else{let r=e.stencilBuffer?o.DEPTH_STENCIL_ATTACHMENT:o.DEPTH_ATTACHMENT,i=t.__webglDepthbuffer[n];o.bindRenderbuffer(o.RENDERBUFFER,i),o.framebufferRenderbuffer(o.FRAMEBUFFER,r,o.RENDERBUFFER,i)}}else if(e.texture.mipmaps.length>0?c.bindFramebuffer(o.FRAMEBUFFER,t.__webglFramebuffer[0]):c.bindFramebuffer(o.FRAMEBUFFER,t.__webglFramebuffer),t.__webglDepthbuffer===void 0)t.__webglDepthbuffer=o.createRenderbuffer(),_e(t.__webglDepthbuffer,e,!1);else{let n=e.stencilBuffer?o.DEPTH_STENCIL_ATTACHMENT:o.DEPTH_ATTACHMENT,r=t.__webglDepthbuffer;o.bindRenderbuffer(o.RENDERBUFFER,r),o.framebufferRenderbuffer(o.FRAMEBUFFER,n,o.RENDERBUFFER,r)}c.bindFramebuffer(o.FRAMEBUFFER,null)}let be=[];function xe(e){return Math.min(u.maxSamples,e.samples)}function Se(e){let t=l.get(e);return e.samples>0&&s.has(`WEBGL_multisampled_render_to_texture`)===!0&&t.__useRenderToTexture!==!1}function Ce(e){let t=f.render.frame;_.get(e)!==t&&(_.set(e,t),e.update())}function we(e,t){let n=e.colorSpace,r=e.format,i=e.type;return e.isCompressedTexture===!0||e.isVideoTexture===!0||n!==`srgb-linear`&&n!==``&&(He.getTransfer(n)===`srgb`?(r!==1023||i!==1009)&&L(`WebGLTextures: sRGB encoded textures have to use RGBAFormat and UnsignedByteType.`):R(`WebGLTextures: Unsupported texture color space:`,n)),t}function Te(e){return typeof HTMLImageElement<`u`&&e instanceof HTMLImageElement?(h.width=e.naturalWidth||e.width,h.height=e.naturalHeight||e.height):typeof VideoFrame<`u`&&e instanceof VideoFrame?(h.width=e.displayWidth,h.height=e.displayHeight):(h.width=e.width,h.height=e.height),h}this.allocateTextureUnit=function(){let e=I;return e>=u.maxTextures&&L(`WebGLTextures: Trying to use `+(e+1)+` texture units while this GPU supports only `+u.maxTextures),I+=1,e},this.resetTextureUnits=function(){I=0},this.getTextureUnits=function(){return I},this.setTextureUnits=function(e){I=e},this.setTexture2D=se,this.setTexture2DArray=function(e,t){let n=l.get(e);e.isRenderTargetTexture===!1&&e.version>0&&n.__version!==e.version?me(n,e,t):(e.isExternalTexture&&(n.__webglTexture=e.sourceTexture?e.sourceTexture:null),c.bindTexture(o.TEXTURE_2D_ARRAY,n.__webglTexture,o.TEXTURE0+t))},this.setTexture3D=function(e,t){let n=l.get(e);e.isRenderTargetTexture===!1&&e.version>0&&n.__version!==e.version?me(n,e,t):c.bindTexture(o.TEXTURE_3D,n.__webglTexture,o.TEXTURE0+t)},this.setTextureCube=ce,this.rebindTextures=function(e,t,n){let r=l.get(e);t!==void 0&&ge(r.__webglFramebuffer,e,e.texture,o.COLOR_ATTACHMENT0,o.TEXTURE_2D,0),n!==void 0&&ye(e)},this.setupRenderTarget=function(e){let t=e.texture,n=l.get(e),r=l.get(t);e.addEventListener(`dispose`,te),N(e);let i=e.textures,a=e.isWebGLCubeRenderTarget===!0,s=i.length>1;if(s||(r.__webglTexture===void 0&&(r.__webglTexture=o.createTexture()),r.__version=t.version,f.memory.textures++),a){n.__webglFramebuffer=[];for(let e=0;e<6;e++)if(t.mipmaps.length>0){n.__webglFramebuffer[e]=[];for(let r=0;r<t.mipmaps.length;r++)n.__webglFramebuffer[e][r]=o.createFramebuffer()}else n.__webglFramebuffer[e]=o.createFramebuffer()}else{if(t.mipmaps.length>0){n.__webglFramebuffer=[];for(let e=0;e<t.mipmaps.length;e++)n.__webglFramebuffer[e]=o.createFramebuffer()}else n.__webglFramebuffer=o.createFramebuffer();if(s)for(let e=0,t=i.length;e<t;e++){let t=l.get(i[e]);t.__webglTexture===void 0&&(t.__webglTexture=o.createTexture(),f.memory.textures++)}if(e.samples>0&&Se(e)===!1){n.__webglMultisampledFramebuffer=o.createFramebuffer(),n.__webglColorRenderbuffer=[],c.bindFramebuffer(o.FRAMEBUFFER,n.__webglMultisampledFramebuffer);for(let t=0;t<i.length;t++){let r=i[t];n.__webglColorRenderbuffer[t]=o.createRenderbuffer(),o.bindRenderbuffer(o.RENDERBUFFER,n.__webglColorRenderbuffer[t]);let a=d.convert(r.format,r.colorSpace),s=d.convert(r.type),c=k(r.internalFormat,a,s,r.normalized,r.colorSpace,e.isXRRenderTarget===!0),l=xe(e);o.renderbufferStorageMultisample(o.RENDERBUFFER,l,c,e.width,e.height),o.framebufferRenderbuffer(o.FRAMEBUFFER,o.COLOR_ATTACHMENT0+t,o.RENDERBUFFER,n.__webglColorRenderbuffer[t])}o.bindRenderbuffer(o.RENDERBUFFER,null),e.depthBuffer&&(n.__webglDepthRenderbuffer=o.createRenderbuffer(),_e(n.__webglDepthRenderbuffer,e,!0)),c.bindFramebuffer(o.FRAMEBUFFER,null)}}if(a){c.bindTexture(o.TEXTURE_CUBE_MAP,r.__webglTexture),de(o.TEXTURE_CUBE_MAP,t);for(let r=0;r<6;r++)if(t.mipmaps.length>0)for(let i=0;i<t.mipmaps.length;i++)ge(n.__webglFramebuffer[r][i],e,t,o.COLOR_ATTACHMENT0,o.TEXTURE_CUBE_MAP_POSITIVE_X+r,i);else ge(n.__webglFramebuffer[r],e,t,o.COLOR_ATTACHMENT0,o.TEXTURE_CUBE_MAP_POSITIVE_X+r,0);E(t)?D(o.TEXTURE_CUBE_MAP):t.mipmaps.length>0&&o.texParameteri(o.TEXTURE_CUBE_MAP,o.TEXTURE_MAX_LEVEL,t.mipmaps.length-1),c.unbindTexture()}else if(s){for(let t=0,r=i.length;t<r;t++){let r=i[t],a=l.get(r),s=o.TEXTURE_2D;(e.isWebGL3DRenderTarget||e.isWebGLArrayRenderTarget)&&(s=e.isWebGL3DRenderTarget?o.TEXTURE_3D:o.TEXTURE_2D_ARRAY),c.bindTexture(s,a.__webglTexture),de(s,r),ge(n.__webglFramebuffer,e,r,o.COLOR_ATTACHMENT0+t,s,0),E(r)&&D(s)}c.unbindTexture()}else{let i=o.TEXTURE_2D;if((e.isWebGL3DRenderTarget||e.isWebGLArrayRenderTarget)&&(i=e.isWebGL3DRenderTarget?o.TEXTURE_3D:o.TEXTURE_2D_ARRAY),c.bindTexture(i,r.__webglTexture),de(i,t),t.mipmaps.length>0)for(let r=0;r<t.mipmaps.length;r++)ge(n.__webglFramebuffer[r],e,t,o.COLOR_ATTACHMENT0,i,r);else ge(n.__webglFramebuffer,e,t,o.COLOR_ATTACHMENT0,i,0);E(t)?D(i):t.mipmaps.length>0&&o.texParameteri(i,o.TEXTURE_MAX_LEVEL,t.mipmaps.length-1),c.unbindTexture()}e.depthBuffer&&ye(e)},this.updateRenderTargetMipmap=function(e){let t=e.textures;for(let n=0,r=t.length;n<r;n++){let r=t[n];if(E(r)&&r.mipmapsAutoUpdate===!0){let t=O(e),n=l.get(r).__webglTexture;c.bindTexture(t,n),D(t),c.unbindTexture()}}},this.updateMultisampleRenderTarget=function(e){if(e.samples>0){if(Se(e)===!1){let t=e.textures,n=e.width,r=e.height,i=o.COLOR_BUFFER_BIT,a=e.stencilBuffer?o.DEPTH_STENCIL_ATTACHMENT:o.DEPTH_ATTACHMENT,s=l.get(e),u=t.length>1;if(u)for(let e=0;e<t.length;e++)c.bindFramebuffer(o.FRAMEBUFFER,s.__webglMultisampledFramebuffer),o.framebufferRenderbuffer(o.FRAMEBUFFER,o.COLOR_ATTACHMENT0+e,o.RENDERBUFFER,null),c.bindFramebuffer(o.FRAMEBUFFER,s.__webglFramebuffer),o.framebufferTexture2D(o.DRAW_FRAMEBUFFER,o.COLOR_ATTACHMENT0+e,o.TEXTURE_2D,null,0);c.bindFramebuffer(o.READ_FRAMEBUFFER,s.__webglMultisampledFramebuffer),e.texture.mipmaps.length>0?c.bindFramebuffer(o.DRAW_FRAMEBUFFER,s.__webglFramebuffer[0]):c.bindFramebuffer(o.DRAW_FRAMEBUFFER,s.__webglFramebuffer);for(let c=0;c<t.length;c++){if(e.resolveDepthBuffer&&(e.depthBuffer&&(i|=o.DEPTH_BUFFER_BIT),e.stencilBuffer&&e.resolveStencilBuffer&&(i|=o.STENCIL_BUFFER_BIT)),u){o.framebufferRenderbuffer(o.READ_FRAMEBUFFER,o.COLOR_ATTACHMENT0,o.RENDERBUFFER,s.__webglColorRenderbuffer[c]);let e=l.get(t[c]).__webglTexture;o.framebufferTexture2D(o.DRAW_FRAMEBUFFER,o.COLOR_ATTACHMENT0,o.TEXTURE_2D,e,0)}o.blitFramebuffer(0,0,n,r,0,0,n,r,i,o.NEAREST),m===!0&&(be.length=0,be.push(o.COLOR_ATTACHMENT0+c),e.depthBuffer&&e.storeMultisampledDepthBuffer===!1&&be.push(a),o.invalidateFramebuffer(o.READ_FRAMEBUFFER,be))}if(c.bindFramebuffer(o.READ_FRAMEBUFFER,null),c.bindFramebuffer(o.DRAW_FRAMEBUFFER,null),u)for(let e=0;e<t.length;e++){c.bindFramebuffer(o.FRAMEBUFFER,s.__webglMultisampledFramebuffer),o.framebufferRenderbuffer(o.FRAMEBUFFER,o.COLOR_ATTACHMENT0+e,o.RENDERBUFFER,s.__webglColorRenderbuffer[e]);let n=l.get(t[e]).__webglTexture;c.bindFramebuffer(o.FRAMEBUFFER,s.__webglFramebuffer),o.framebufferTexture2D(o.DRAW_FRAMEBUFFER,o.COLOR_ATTACHMENT0+e,o.TEXTURE_2D,n,0)}c.bindFramebuffer(o.DRAW_FRAMEBUFFER,s.__webglMultisampledFramebuffer)}else if(e.depthBuffer&&e.storeMultisampledDepthBuffer===!1&&m){let t=e.stencilBuffer?o.DEPTH_STENCIL_ATTACHMENT:o.DEPTH_ATTACHMENT;o.invalidateFramebuffer(o.DRAW_FRAMEBUFFER,[t])}}},this.setupDepthRenderbuffer=ye,this.setupFrameBufferTexture=ge,this.useMultisampledRTT=Se,this.dispose=function(){for(let e of x){let t=e.deref();t!==void 0&&(t.isRenderTarget===!0?F(t):ne(t))}x.clear(),v.clear()}}function sl(e,t){function n(n,r=``){let i,a=He.getTransfer(r);if(n===1009)return e.UNSIGNED_BYTE;if(n===1017)return e.UNSIGNED_SHORT_4_4_4_4;if(n===1018)return e.UNSIGNED_SHORT_5_5_5_1;if(n===35902)return e.UNSIGNED_INT_5_9_9_9_REV;if(n===35899)return e.UNSIGNED_INT_10F_11F_11F_REV;if(n===1010)return e.BYTE;if(n===1011)return e.SHORT;if(n===1012)return e.UNSIGNED_SHORT;if(n===1013)return e.INT;if(n===1014)return e.UNSIGNED_INT;if(n===1015)return e.FLOAT;if(n===1016)return e.HALF_FLOAT;if(n===1021)return e.ALPHA;if(n===1022)return e.RGB;if(n===1023)return e.RGBA;if(n===1026)return e.DEPTH_COMPONENT;if(n===1027)return e.DEPTH_STENCIL;if(n===1028)return e.RED;if(n===1029)return e.RED_INTEGER;if(n===1030)return e.RG;if(n===1031)return e.RG_INTEGER;if(n===1033)return e.RGBA_INTEGER;if(n===33776||n===33777||n===33778||n===33779){if(a===`srgb`){if(i=t.get(`WEBGL_compressed_texture_s3tc_srgb`),i!==null){if(n===33776)return i.COMPRESSED_SRGB_S3TC_DXT1_EXT;if(n===33777)return i.COMPRESSED_SRGB_ALPHA_S3TC_DXT1_EXT;if(n===33778)return i.COMPRESSED_SRGB_ALPHA_S3TC_DXT3_EXT;if(n===33779)return i.COMPRESSED_SRGB_ALPHA_S3TC_DXT5_EXT}else return null}else if(i=t.get(`WEBGL_compressed_texture_s3tc`),i!==null){if(n===33776)return i.COMPRESSED_RGB_S3TC_DXT1_EXT;if(n===33777)return i.COMPRESSED_RGBA_S3TC_DXT1_EXT;if(n===33778)return i.COMPRESSED_RGBA_S3TC_DXT3_EXT;if(n===33779)return i.COMPRESSED_RGBA_S3TC_DXT5_EXT}else return null}if(n===35840||n===35841||n===35842||n===35843){if(i=t.get(`WEBGL_compressed_texture_pvrtc`),i!==null){if(n===35840)return i.COMPRESSED_RGB_PVRTC_4BPPV1_IMG;if(n===35841)return i.COMPRESSED_RGB_PVRTC_2BPPV1_IMG;if(n===35842)return i.COMPRESSED_RGBA_PVRTC_4BPPV1_IMG;if(n===35843)return i.COMPRESSED_RGBA_PVRTC_2BPPV1_IMG}else return null}if(n===36196||n===37492||n===37496||n===37488||n===37489||n===37490||n===37491){if(i=t.get(`WEBGL_compressed_texture_etc`),i!==null){if(n===36196||n===37492)return a===`srgb`?i.COMPRESSED_SRGB8_ETC2:i.COMPRESSED_RGB8_ETC2;if(n===37496)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ETC2_EAC:i.COMPRESSED_RGBA8_ETC2_EAC;if(n===37488)return i.COMPRESSED_R11_EAC;if(n===37489)return i.COMPRESSED_SIGNED_R11_EAC;if(n===37490)return i.COMPRESSED_RG11_EAC;if(n===37491)return i.COMPRESSED_SIGNED_RG11_EAC}else return null}if(n===37808||n===37809||n===37810||n===37811||n===37812||n===37813||n===37814||n===37815||n===37816||n===37817||n===37818||n===37819||n===37820||n===37821){if(i=t.get(`WEBGL_compressed_texture_astc`),i!==null){if(n===37808)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_4x4_KHR:i.COMPRESSED_RGBA_ASTC_4x4_KHR;if(n===37809)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_5x4_KHR:i.COMPRESSED_RGBA_ASTC_5x4_KHR;if(n===37810)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_5x5_KHR:i.COMPRESSED_RGBA_ASTC_5x5_KHR;if(n===37811)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_6x5_KHR:i.COMPRESSED_RGBA_ASTC_6x5_KHR;if(n===37812)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_6x6_KHR:i.COMPRESSED_RGBA_ASTC_6x6_KHR;if(n===37813)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_8x5_KHR:i.COMPRESSED_RGBA_ASTC_8x5_KHR;if(n===37814)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_8x6_KHR:i.COMPRESSED_RGBA_ASTC_8x6_KHR;if(n===37815)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_8x8_KHR:i.COMPRESSED_RGBA_ASTC_8x8_KHR;if(n===37816)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_10x5_KHR:i.COMPRESSED_RGBA_ASTC_10x5_KHR;if(n===37817)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_10x6_KHR:i.COMPRESSED_RGBA_ASTC_10x6_KHR;if(n===37818)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_10x8_KHR:i.COMPRESSED_RGBA_ASTC_10x8_KHR;if(n===37819)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_10x10_KHR:i.COMPRESSED_RGBA_ASTC_10x10_KHR;if(n===37820)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_12x10_KHR:i.COMPRESSED_RGBA_ASTC_12x10_KHR;if(n===37821)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_12x12_KHR:i.COMPRESSED_RGBA_ASTC_12x12_KHR}else return null}if(n===36492||n===36494||n===36495){if(i=t.get(`EXT_texture_compression_bptc`),i!==null){if(n===36492)return a===`srgb`?i.COMPRESSED_SRGB_ALPHA_BPTC_UNORM_EXT:i.COMPRESSED_RGBA_BPTC_UNORM_EXT;if(n===36494)return i.COMPRESSED_RGB_BPTC_SIGNED_FLOAT_EXT;if(n===36495)return i.COMPRESSED_RGB_BPTC_UNSIGNED_FLOAT_EXT}else return null}if(n===36283||n===36284||n===36285||n===36286){if(i=t.get(`EXT_texture_compression_rgtc`),i!==null){if(n===36283)return i.COMPRESSED_RED_RGTC1_EXT;if(n===36284)return i.COMPRESSED_SIGNED_RED_RGTC1_EXT;if(n===36285)return i.COMPRESSED_RED_GREEN_RGTC2_EXT;if(n===36286)return i.COMPRESSED_SIGNED_RED_GREEN_RGTC2_EXT}else return null}return n===1020?e.UNSIGNED_INT_24_8:e[n]===void 0?null:e[n]}return{convert:n}}var cl=`
void main() {

	gl_Position = vec4( position, 1.0 );

}`,ll=`
uniform sampler2DArray depthColor;
uniform float depthWidth;
uniform float depthHeight;

void main() {

	vec2 coord = vec2( gl_FragCoord.x / depthWidth, gl_FragCoord.y / depthHeight );

	if ( coord.x >= 1.0 ) {

		gl_FragDepth = texture( depthColor, vec3( coord.x - 1.0, coord.y, 1 ) ).r;

	} else {

		gl_FragDepth = texture( depthColor, vec3( coord.x, coord.y, 0 ) ).r;

	}

}`,ul=class{constructor(){this.texture=null,this.mesh=null,this.depthNear=0,this.depthFar=0}init(e,t){if(this.texture===null){let n=new di(e.texture);(e.depthNear!==t.depthNear||e.depthFar!==t.depthFar)&&(this.depthNear=e.depthNear,this.depthFar=e.depthFar),this.texture=n}}getMesh(e){if(this.texture!==null&&this.mesh===null){let t=e.cameras[0].viewport,n=new zi({vertexShader:cl,fragmentShader:ll,uniforms:{depthColor:{value:this.texture},depthWidth:{value:t.z},depthHeight:{value:t.w}}});this.mesh=new Y(new ki(20,20),n)}return this.mesh}reset(){this.texture=null,this.mesh=null}getDepthTexture(){return this.texture}},dl=class extends B{constructor(e,t){super();let n=this,r=null,i=1,a=null,s=`local-floor`,l=1,u=null,d=null,f=null,_=null,v=null,y=null,b=typeof XRWebGLBinding<`u`,x=new ul,S={},C=t.getContextAttributes(),w=null,T=null,E=[],D=[],O=new U,k=null,A=null,j=new ja;j.viewport=new Qe;let M=new ja;M.viewport=new Qe;let N=[j,M],P=new Va,ee=null,te=null;this.cameraAutoUpdate=!0,this.enabled=!1,this.isPresenting=!1,this.getController=function(e){let t=E[e];return t===void 0&&(t=new Nt,E[e]=t),t.getTargetRaySpace()},this.getControllerGrip=function(e){let t=E[e];return t===void 0&&(t=new Nt,E[e]=t),t.getGripSpace()},this.getHand=function(e){let t=E[e];return t===void 0&&(t=new Nt,E[e]=t),t.getHandSpace()};function ne(e){let t=D.indexOf(e.inputSource);if(t===-1)return;let n=E[t];n!==void 0&&(n.update(e.inputSource,e.frame,u||a),n.dispatchEvent({type:e.type,data:e.inputSource}))}function F(){r.removeEventListener(`select`,ne),r.removeEventListener(`selectstart`,ne),r.removeEventListener(`selectend`,ne),r.removeEventListener(`squeeze`,ne),r.removeEventListener(`squeezestart`,ne),r.removeEventListener(`squeezeend`,ne),r.removeEventListener(`end`,F),r.removeEventListener(`inputsourceschange`,re);for(let e=0;e<E.length;e++){let t=D[e];t!==null&&(D[e]=null,E[e].disconnect(t))}ee=null,te=null,x.reset();for(let e in S)delete S[e];if(e.setRenderTarget(w),v=null,_=null,f=null,r=null,T=null,R.stop(),n.isPresenting=!1,e.setPixelRatio(k),e.setSize(O.width,O.height,!1),A!==null){let e=A.camera;e.fov=A.fov,e.zoom=A.zoom,e.updateProjectionMatrix(),A=null}n.dispatchEvent({type:`sessionend`})}this.setFramebufferScaleFactor=function(e){i=e,n.isPresenting===!0&&L(`WebXRManager: Cannot change framebuffer scale while presenting.`)},this.setReferenceSpaceType=function(e){s=e,n.isPresenting===!0&&L(`WebXRManager: Cannot change reference space type while presenting.`)},this.getReferenceSpace=function(){return u||a},this.setReferenceSpace=function(e){u=e},this.getBaseLayer=function(){return _===null?v:_},this.getBinding=function(){return f===null&&b&&(f=new XRWebGLBinding(r,t)),f},this.getFrame=function(){return y},this.getSession=function(){return r},this.setSession=async function(d){if(r=d,r!==null){if(w=e.getRenderTarget(),r.addEventListener(`select`,ne),r.addEventListener(`selectstart`,ne),r.addEventListener(`selectend`,ne),r.addEventListener(`squeeze`,ne),r.addEventListener(`squeezestart`,ne),r.addEventListener(`squeezeend`,ne),r.addEventListener(`end`,F),r.addEventListener(`inputsourceschange`,re),C.xrCompatible!==!0&&await t.makeXRCompatible(),k=e.getPixelRatio(),e.getSize(O),b&&`createProjectionLayer`in XRWebGLBinding.prototype){let n=null,a=null,s=null;C.depth&&(s=C.stencil?t.DEPTH24_STENCIL8:t.DEPTH_COMPONENT24,n=C.stencil?g:h,a=C.stencil?p:c);let l={colorFormat:t.RGBA8,depthFormat:s,scaleFactor:i};f=this.getBinding(),_=f.createProjectionLayer(l),r.updateRenderState({layers:[_]}),e.setPixelRatio(1),e.setSize(_.textureWidth,_.textureHeight,!1),T=new et(_.textureWidth,_.textureHeight,{format:m,type:o,depthTexture:new li(_.textureWidth,_.textureHeight,a,void 0,void 0,void 0,void 0,void 0,void 0,n),stencilBuffer:C.stencil,colorSpace:e.outputColorSpace,samples:C.antialias?4:0,resolveDepthBuffer:_.ignoreDepthValues===!1,resolveStencilBuffer:_.ignoreDepthValues===!1,storeMultisampledDepthBuffer:_.ignoreDepthValues===!1,storeMultisampledStencilBuffer:_.ignoreDepthValues===!1})}else{let n={antialias:C.antialias,alpha:!0,depth:C.depth,stencil:C.stencil,framebufferScaleFactor:i};v=new XRWebGLLayer(r,t,n),r.updateRenderState({baseLayer:v}),e.setPixelRatio(1),e.setSize(v.framebufferWidth,v.framebufferHeight,!1),T=new et(v.framebufferWidth,v.framebufferHeight,{format:m,type:o,colorSpace:e.outputColorSpace,stencilBuffer:C.stencil,resolveDepthBuffer:v.ignoreDepthValues===!1,resolveStencilBuffer:v.ignoreDepthValues===!1,storeMultisampledDepthBuffer:v.ignoreDepthValues===!1,storeMultisampledStencilBuffer:v.ignoreDepthValues===!1})}T.isXRRenderTarget=!0,this.setFoveation(l),u=null,a=await r.requestReferenceSpace(s),R.setContext(r),R.start(),n.isPresenting=!0,n.dispatchEvent({type:`sessionstart`})}},this.getEnvironmentBlendMode=function(){if(r!==null)return r.environmentBlendMode},this.getDepthTexture=function(){return x.getDepthTexture()};function re(e){for(let t=0;t<e.removed.length;t++){let n=e.removed[t],r=D.indexOf(n);r>=0&&(D[r]=null,E[r].disconnect(n))}for(let t=0;t<e.added.length;t++){let n=e.added[t],r=D.indexOf(n);if(r===-1){for(let e=0;e<E.length;e++)if(e>=D.length){D.push(n),r=e;break}else if(D[e]===null){D[e]=n,r=e;break}if(r===-1)break}let i=E[r];i&&i.connect(n)}}function ie(e,t){t===null?e.matrixWorld.copy(e.matrix):e.matrixWorld.multiplyMatrices(t.matrixWorld,e.matrix),e.matrixWorldInverse.copy(e.matrixWorld).invert()}this.updateCamera=function(e){if(r===null)return;let t=e.near,n=e.far;x.texture!==null&&(x.depthNear>0&&(t=x.depthNear),x.depthFar>0&&(n=x.depthFar)),P.near=M.near=j.near=t,P.far=M.far=j.far=n,(ee!==P.near||te!==P.far)&&(r.updateRenderState({depthNear:P.near,depthFar:P.far}),ee=P.near,te=P.far),P.layers.mask=e.layers.mask|6,j.layers.mask=P.layers.mask&-5,M.layers.mask=P.layers.mask&-3;let i=e.parent,a=P.cameras;ie(P,i);for(let e=0;e<a.length;e++)ie(a[e],i);P.projectionMatrix.copy(j.projectionMatrix),P.projectionMatrixInverse.copy(j.projectionMatrixInverse),A===null&&e.isPerspectiveCamera&&(A={camera:e,fov:e.fov,zoom:e.zoom}),ae(e,P,i)};function ae(e,t,n){n===null?e.matrix.copy(t.matrixWorld):(e.matrix.copy(n.matrixWorld),e.matrix.invert(),e.matrix.multiply(t.matrixWorld)),e.matrix.decompose(e.position,e.quaternion,e.scale),e.updateMatrixWorld(!0),e.projectionMatrix.copy(t.projectionMatrix),e.projectionMatrixInverse.copy(t.projectionMatrixInverse),e.isPerspectiveCamera&&(e.fov=fe*2*Math.atan(1/e.projectionMatrix.elements[5]),e.zoom=1)}this.getCamera=function(){return P},this.getFoveation=function(){if(_!==null||v!==null)return l},this.setFoveation=function(e){l=e,_!==null&&(_.fixedFoveation=e),v!==null&&v.fixedFoveation!==void 0&&(v.fixedFoveation=e)},this.hasDepthSensing=function(){return x.texture!==null},this.getDepthSensingMesh=function(){return x.getMesh(P)},this.getCameraTexture=function(e){return S[e]};let oe=null;function I(t,i){if(d=i.getViewerPose(u||a),y=i,d!==null){let t=d.views;v!==null&&(e.setRenderTargetFramebuffer(T,v.framebuffer),e.setRenderTarget(T));let i=!1;t.length!==P.cameras.length&&(P.cameras.length=0,i=!0);for(let n=0;n<t.length;n++){let r=t[n],a=null;if(v!==null)a=v.getViewport(r);else{let t=f.getViewSubImage(_,r);a=t.viewport,n===0&&(e.setRenderTargetTextures(T,t.colorTexture,t.depthStencilTexture),e.setRenderTarget(T))}let o=N[n];o===void 0&&(o=new ja,o.layers.enable(n),o.viewport=new Qe,N[n]=o),o.matrix.fromArray(r.transform.matrix),o.matrix.decompose(o.position,o.quaternion,o.scale),o.projectionMatrix.fromArray(r.projectionMatrix),o.projectionMatrixInverse.copy(o.projectionMatrix).invert(),o.viewport.set(a.x,a.y,a.width,a.height),n===0&&(P.matrix.copy(o.matrix),P.matrix.decompose(P.position,P.quaternion,P.scale)),i===!0&&P.cameras.push(o)}let a=r.enabledFeatures;if(a&&a.includes(`depth-sensing`)&&r.depthUsage==`gpu-optimized`&&b){f=n.getBinding();let e=f.getDepthInformation(t[0]);e&&e.isValid&&e.texture&&x.init(e,r.renderState)}if(a&&a.includes(`camera-access`)&&b){e.state.unbindTexture(),f=n.getBinding();for(let e=0;e<t.length;e++){let n=t[e].camera;if(n){let e=S[n];e||(e=new di,S[n]=e);let t=f.getCameraImage(n);e.sourceTexture=t}}}}for(let e=0;e<E.length;e++){let t=D[e],n=E[e];t!==null&&n!==void 0&&n.update(t,i,u||a)}oe&&oe(t,i),i.detectedPlanes&&n.dispatchEvent({type:`planesdetected`,data:i}),y=null}let R=new co;R.setAnimationLoop(I),this.setAnimationLoop=function(e){oe=e},this.dispose=function(){}}},fl=new rt,pl=new Re;pl.set(-1,0,0,0,1,0,0,0,1);function ml(e,t){function n(e,t){e.matrixAutoUpdate===!0&&e.updateMatrix(),t.value.copy(e.matrix)}function r(t,n){n.color.getRGB(t.fogColor.value,Z(e)),n.isFog?(t.fogNear.value=n.near,t.fogFar.value=n.far):n.isFogExp2&&(t.fogDensity.value=n.density)}function i(e,t,n,r,i){t.isNodeMaterial?t.uniformsNeedUpdate=!1:t.isMeshBasicMaterial?a(e,t):t.isMeshLambertMaterial?(a(e,t),t.envMap&&(e.envMapIntensity.value=t.envMapIntensity)):t.isMeshToonMaterial?(a(e,t),d(e,t)):t.isMeshPhongMaterial?(a(e,t),u(e,t),t.envMap&&(e.envMapIntensity.value=t.envMapIntensity)):t.isMeshStandardMaterial?(a(e,t),f(e,t),t.isMeshPhysicalMaterial&&p(e,t,i)):t.isMeshMatcapMaterial?(a(e,t),m(e,t)):t.isMeshDepthMaterial?a(e,t):t.isMeshDistanceMaterial?(a(e,t),h(e,t)):t.isMeshNormalMaterial?a(e,t):t.isLineBasicMaterial?(o(e,t),t.isLineDashedMaterial&&s(e,t)):t.isPointsMaterial?c(e,t,n,r):t.isSpriteMaterial?l(e,t):t.isShadowMaterial?(e.color.value.copy(t.color),e.opacity.value=t.opacity):t.isShaderMaterial&&(t.uniformsNeedUpdate=!1)}function a(e,r){e.opacity.value=r.opacity,r.color&&e.diffuse.value.copy(r.color),r.emissive&&e.emissive.value.copy(r.emissive).multiplyScalar(r.emissiveIntensity),r.map&&(e.map.value=r.map,n(r.map,e.mapTransform)),r.alphaMap&&(e.alphaMap.value=r.alphaMap,n(r.alphaMap,e.alphaMapTransform)),r.bumpMap&&(e.bumpMap.value=r.bumpMap,n(r.bumpMap,e.bumpMapTransform),e.bumpScale.value=r.bumpScale,r.side===1&&(e.bumpScale.value*=-1)),r.normalMap&&(e.normalMap.value=r.normalMap,n(r.normalMap,e.normalMapTransform),e.normalScale.value.copy(r.normalScale),r.side===1&&e.normalScale.value.negate()),r.displacementMap&&(e.displacementMap.value=r.displacementMap,n(r.displacementMap,e.displacementMapTransform),e.displacementScale.value=r.displacementScale,e.displacementBias.value=r.displacementBias),r.emissiveMap&&(e.emissiveMap.value=r.emissiveMap,n(r.emissiveMap,e.emissiveMapTransform)),r.specularMap&&(e.specularMap.value=r.specularMap,n(r.specularMap,e.specularMapTransform)),r.alphaTest>0&&(e.alphaTest.value=r.alphaTest);let i=t.get(r),a=i.envMap,o=i.envMapRotation;a&&(e.envMap.value=a,e.envMapRotation.value.setFromMatrix4(fl.makeRotationFromEuler(o)).transpose(),a.isCubeTexture&&a.isRenderTargetTexture===!1&&e.envMapRotation.value.premultiply(pl),e.reflectivity.value=r.reflectivity,e.ior.value=r.ior,e.refractionRatio.value=r.refractionRatio),r.lightMap&&(e.lightMap.value=r.lightMap,e.lightMapIntensity.value=r.lightMapIntensity,n(r.lightMap,e.lightMapTransform)),r.aoMap&&(e.aoMap.value=r.aoMap,e.aoMapIntensity.value=r.aoMapIntensity,n(r.aoMap,e.aoMapTransform))}function o(e,t){e.diffuse.value.copy(t.color),e.opacity.value=t.opacity,t.map&&(e.map.value=t.map,n(t.map,e.mapTransform))}function s(e,t){e.dashSize.value=t.dashSize,e.totalSize.value=t.dashSize+t.gapSize,e.scale.value=t.scale}function c(e,t,r,i){e.diffuse.value.copy(t.color),e.opacity.value=t.opacity,e.size.value=t.size*r,e.scale.value=i*.5,t.map&&(e.map.value=t.map,n(t.map,e.uvTransform)),t.alphaMap&&(e.alphaMap.value=t.alphaMap,n(t.alphaMap,e.alphaMapTransform)),t.alphaTest>0&&(e.alphaTest.value=t.alphaTest)}function l(e,t){e.diffuse.value.copy(t.color),e.opacity.value=t.opacity,e.rotation.value=t.rotation,t.map&&(e.map.value=t.map,n(t.map,e.mapTransform)),t.alphaMap&&(e.alphaMap.value=t.alphaMap,n(t.alphaMap,e.alphaMapTransform)),t.alphaTest>0&&(e.alphaTest.value=t.alphaTest)}function u(e,t){e.specular.value.copy(t.specular),e.shininess.value=Math.max(t.shininess,1e-4)}function d(e,t){t.gradientMap&&(e.gradientMap.value=t.gradientMap)}function f(e,t){e.metalness.value=t.metalness,t.metalnessMap&&(e.metalnessMap.value=t.metalnessMap,n(t.metalnessMap,e.metalnessMapTransform)),e.roughness.value=t.roughness,t.roughnessMap&&(e.roughnessMap.value=t.roughnessMap,n(t.roughnessMap,e.roughnessMapTransform)),t.envMap&&(e.envMapIntensity.value=t.envMapIntensity)}function p(e,t,r){e.ior.value=t.ior,t.diffuseRoughness>0&&(e.diffuseRoughness.value=t.diffuseRoughness,t.diffuseRoughnessMap&&(e.diffuseRoughnessMap.value=t.diffuseRoughnessMap,n(t.diffuseRoughnessMap,e.diffuseRoughnessMapTransform))),t.sheen>0&&(e.sheenColor.value.copy(t.sheenColor).multiplyScalar(t.sheen),e.sheenRoughness.value=t.sheenRoughness,t.sheenColorMap&&(e.sheenColorMap.value=t.sheenColorMap,n(t.sheenColorMap,e.sheenColorMapTransform)),t.sheenRoughnessMap&&(e.sheenRoughnessMap.value=t.sheenRoughnessMap,n(t.sheenRoughnessMap,e.sheenRoughnessMapTransform))),t.clearcoat>0&&(e.clearcoat.value=t.clearcoat,e.clearcoatRoughness.value=t.clearcoatRoughness,t.clearcoatMap&&(e.clearcoatMap.value=t.clearcoatMap,n(t.clearcoatMap,e.clearcoatMapTransform)),t.clearcoatRoughnessMap&&(e.clearcoatRoughnessMap.value=t.clearcoatRoughnessMap,n(t.clearcoatRoughnessMap,e.clearcoatRoughnessMapTransform)),t.clearcoatNormalMap&&(e.clearcoatNormalMap.value=t.clearcoatNormalMap,n(t.clearcoatNormalMap,e.clearcoatNormalMapTransform),e.clearcoatNormalScale.value.copy(t.clearcoatNormalScale),t.side===1&&e.clearcoatNormalScale.value.negate())),t.dispersion>0&&(e.dispersion.value=t.dispersion),t.retroreflectivity>0&&(e.retroreflectivity.value=t.retroreflectivity),t.iridescence>0&&(e.iridescence.value=t.iridescence,e.iridescenceIOR.value=t.iridescenceIOR,e.iridescenceThicknessMinimum.value=t.iridescenceThicknessMinimum,e.iridescenceThicknessMaximum.value=t.iridescenceThicknessMaximum,t.iridescenceMap&&(e.iridescenceMap.value=t.iridescenceMap,n(t.iridescenceMap,e.iridescenceMapTransform)),t.iridescenceThicknessMap&&(e.iridescenceThicknessMap.value=t.iridescenceThicknessMap,n(t.iridescenceThicknessMap,e.iridescenceThicknessMapTransform))),t.transmission>0&&(e.transmission.value=t.transmission,e.transmissionSamplerMap.value=r.texture,e.transmissionSamplerSize.value.set(r.width,r.height),t.transmissionMap&&(e.transmissionMap.value=t.transmissionMap,n(t.transmissionMap,e.transmissionMapTransform)),e.thickness.value=t.thickness,t.thicknessMap&&(e.thicknessMap.value=t.thicknessMap,n(t.thicknessMap,e.thicknessMapTransform)),e.attenuationDistance.value=t.attenuationDistance,e.attenuationColor.value.copy(t.attenuationColor)),t.anisotropy>0&&(e.anisotropyVector.value.set(t.anisotropy*Math.cos(t.anisotropyRotation),t.anisotropy*Math.sin(t.anisotropyRotation)),t.anisotropyMap&&(e.anisotropyMap.value=t.anisotropyMap,n(t.anisotropyMap,e.anisotropyMapTransform))),e.specularIntensity.value=t.specularIntensity,e.specularColor.value.copy(t.specularColor),t.specularColorMap&&(e.specularColorMap.value=t.specularColorMap,n(t.specularColorMap,e.specularColorMapTransform)),t.specularIntensityMap&&(e.specularIntensityMap.value=t.specularIntensityMap,n(t.specularIntensityMap,e.specularIntensityMapTransform))}function m(e,t){t.matcap&&(e.matcap.value=t.matcap)}function h(e,n){let r=t.get(n).light;e.referencePosition.value.setFromMatrixPosition(r.matrixWorld),e.nearDistance.value=r.shadow.camera.near,e.farDistance.value=r.shadow.camera.far}return{refreshFogUniforms:r,refreshMaterialUniforms:i}}function hl(e,t,n,r){let i={},a={};function o(e,t){let n=t.program;r.uniformBlockBinding(e,n,i[e.id])}function s(e,n){let o=i[e.id];o===void 0&&(m(e),o=c(e),i[e.id]=o,e.addEventListener(`dispose`,g));let s=n.program;r.updateUBOMapping(e,s);let u=t.render.frame;a[e.id]!==u&&(l(e),a[e.id]=u)}function c(t){let n=e.createBuffer(),r=t.__size,i=t.usage;return e.bindBuffer(e.UNIFORM_BUFFER,n),e.bufferData(e.UNIFORM_BUFFER,r,i),e.bindBuffer(e.UNIFORM_BUFFER,null),n}function l(t){let n=i[t.id],r=t.uniforms,a=t.__cache;e.bindBuffer(e.UNIFORM_BUFFER,n);for(let e=0,t=r.length;e<t;e++){let t=r[e];if(Array.isArray(t))for(let n=0,r=t.length;n<r;n++)u(t[n],e,n,a);else u(t,e,0,a)}e.bindBuffer(e.UNIFORM_BUFFER,null)}function u(t,n,r,i){if(f(t,n,r,i)===!0){let n=t.__offset,r=t.value;if(Array.isArray(r)){let e=0;for(let n=0;n<r.length;n++){let i=r[n],a=h(i,!0);d(i,t.__data,e),e+=a.storage/Float32Array.BYTES_PER_ELEMENT}}else d(r,t.__data,0);e.bufferSubData(e.UNIFORM_BUFFER,n,t.__data)}}function d(e,t,n){typeof e==`number`||typeof e==`boolean`?t[n]=e:e.isMatrix3?(t[n]=e.elements[0],t[n+1]=e.elements[1],t[n+2]=e.elements[2],t[n+3]=0,t[n+4]=e.elements[3],t[n+5]=e.elements[4],t[n+6]=e.elements[5],t[n+7]=0,t[n+8]=e.elements[6],t[n+9]=e.elements[7],t[n+10]=e.elements[8],t[n+11]=0):ArrayBuffer.isView(e)?t.set(e.subarray(0,t.length-n),n):e.toArray(t,n)}function f(e,t,n,r){let i=e.value,a=t+`_`+n;if(Array.isArray(i)){r[a]===void 0&&(r[a]=[]);let e=r[a],t=!1;for(let n=0;n<i.length;n++)p(i[n],e,n)===!0&&(t=!0);return t}return p(i,r,a)}function p(e,t,n){if(t[n]===void 0)return t[n]=typeof e==`number`||typeof e==`boolean`?e:ArrayBuffer.isView(e)?e.slice():e.clone(),!0;{let r=t[n];if(typeof e==`number`||typeof e==`boolean`){if(r!==e)return t[n]=e,!0}else if(ArrayBuffer.isView(e))return!0;else if(r.equals(e)===!1)return r.copy(e),!0}return!1}function m(e){let t=e.uniforms,n=0;for(let e=0,r=t.length;e<r;e++){let r=Array.isArray(t[e])?t[e]:[t[e]];for(let i=0,a=r.length;i<a;i++){let a=r[i],o=Array.isArray(a.value)?a.value:[a.value],s=Array.isArray(t[e])||Array.isArray(a.value),c=n;for(let e=0,t=o.length;e<t;e++){let t=h(o[e],s),r=n%16,i=r%t.boundary,a=r+i;n+=i,a!==0&&16-a<t.storage&&(n+=16-a),e===0&&(c=n),n+=t.storage}a.__data=new(a.type===`int`?Int32Array:a.type===`uint`?Uint32Array:Float32Array)((n-c)/Float32Array.BYTES_PER_ELEMENT),a.__offset=c}}let r=n%16;return r>0&&(n+=16-r),e.__size=n,e.__cache={},this}function h(e,t){let n={boundary:0,storage:0};return typeof e==`number`||typeof e==`boolean`?(n.boundary=4,n.storage=4):e.isVector2?(n.boundary=8,n.storage=8):e.isVector3||e.isColor?(n.boundary=16,n.storage=12):e.isVector4?(n.boundary=16,n.storage=16):e.isMatrix3?(n.boundary=16,n.storage=48):e.isMatrix4?(n.boundary=16,n.storage=64):e.isTexture?L(`WebGLRenderer: Texture samplers can not be part of an uniforms group.`):ArrayBuffer.isView(e)?(n.boundary=16,n.storage=e.byteLength):L(`WebGLRenderer: Unsupported uniform value type.`,e),t===!0&&(n.boundary=16,n.storage=Math.ceil(n.storage/16)*16),n}function g(t){let n=t.target;n.removeEventListener(`dispose`,g),e.deleteBuffer(i[n.id]),delete i[n.id],delete a[n.id]}function _(){for(let t in i)e.deleteBuffer(i[t]);i={},a={}}return{bind:o,update:s,dispose:_}}var gl=new Uint16Array([12469,15057,12620,14925,13266,14620,13807,14376,14323,13990,14545,13625,14713,13328,14840,12882,14931,12528,14996,12233,15039,11829,15066,11525,15080,11295,15085,10976,15082,10705,15073,10495,13880,14564,13898,14542,13977,14430,14158,14124,14393,13732,14556,13410,14702,12996,14814,12596,14891,12291,14937,11834,14957,11489,14958,11194,14943,10803,14921,10506,14893,10278,14858,9960,14484,14039,14487,14025,14499,13941,14524,13740,14574,13468,14654,13106,14743,12678,14818,12344,14867,11893,14889,11509,14893,11180,14881,10751,14852,10428,14812,10128,14765,9754,14712,9466,14764,13480,14764,13475,14766,13440,14766,13347,14769,13070,14786,12713,14816,12387,14844,11957,14860,11549,14868,11215,14855,10751,14825,10403,14782,10044,14729,9651,14666,9352,14599,9029,14967,12835,14966,12831,14963,12804,14954,12723,14936,12564,14917,12347,14900,11958,14886,11569,14878,11247,14859,10765,14828,10401,14784,10011,14727,9600,14660,9289,14586,8893,14508,8533,15111,12234,15110,12234,15104,12216,15092,12156,15067,12010,15028,11776,14981,11500,14942,11205,14902,10752,14861,10393,14812,9991,14752,9570,14682,9252,14603,8808,14519,8445,14431,8145,15209,11449,15208,11451,15202,11451,15190,11438,15163,11384,15117,11274,15055,10979,14994,10648,14932,10343,14871,9936,14803,9532,14729,9218,14645,8742,14556,8381,14461,8020,14365,7603,15273,10603,15272,10607,15267,10619,15256,10631,15231,10614,15182,10535,15118,10389,15042,10167,14963,9787,14883,9447,14800,9115,14710,8665,14615,8318,14514,7911,14411,7507,14279,7198,15314,9675,15313,9683,15309,9712,15298,9759,15277,9797,15229,9773,15166,9668,15084,9487,14995,9274,14898,8910,14800,8539,14697,8234,14590,7790,14479,7409,14367,7067,14178,6621,15337,8619,15337,8631,15333,8677,15325,8769,15305,8871,15264,8940,15202,8909,15119,8775,15022,8565,14916,8328,14804,8009,14688,7614,14569,7287,14448,6888,14321,6483,14088,6171,15350,7402,15350,7419,15347,7480,15340,7613,15322,7804,15287,7973,15229,8057,15148,8012,15046,7846,14933,7611,14810,7357,14682,7069,14552,6656,14421,6316,14251,5948,14007,5528,15356,5942,15356,5977,15353,6119,15348,6294,15332,6551,15302,6824,15249,7044,15171,7122,15070,7050,14949,6861,14818,6611,14679,6349,14538,6067,14398,5651,14189,5311,13935,4958,15359,4123,15359,4153,15356,4296,15353,4646,15338,5160,15311,5508,15263,5829,15188,6042,15088,6094,14966,6001,14826,5796,14678,5543,14527,5287,14377,4985,14133,4586,13869,4257,15360,1563,15360,1642,15358,2076,15354,2636,15341,3350,15317,4019,15273,4429,15203,4732,15105,4911,14981,4932,14836,4818,14679,4621,14517,4386,14359,4156,14083,3795,13808,3437,15360,122,15360,137,15358,285,15355,636,15344,1274,15322,2177,15281,2765,15215,3223,15120,3451,14995,3569,14846,3567,14681,3466,14511,3305,14344,3121,14037,2800,13753,2467,15360,0,15360,1,15359,21,15355,89,15346,253,15325,479,15287,796,15225,1148,15133,1492,15008,1749,14856,1882,14685,1886,14506,1783,14324,1608,13996,1398,13702,1183]),_l=null;function vl(){return _l===null&&(_l=new Tr(gl,16,16,y,u),_l.name=`DFG_LUT`,_l.minFilter=i,_l.magFilter=i,_l.wrapS=t,_l.wrapT=t,_l.generateMipmaps=!1,_l.needsUpdate=!0),_l}var yl=class{constructor(e={}){let{canvas:t=ie(),context:n=null,depth:r=!0,stencil:i=!1,alpha:l=!1,antialias:m=!1,premultipliedAlpha:h=!0,preserveDrawingBuffer:g=!1,powerPreference:_=`default`,failIfMajorPerformanceCaveat:y=!1,reversedDepthBuffer:S=!1,outputBufferType:C=o}=e;this.isWebGLRenderer=!0;let w;if(n!==null){if(typeof WebGLRenderingContext<`u`&&n instanceof WebGLRenderingContext)throw Error(`THREE.WebGLRenderer: WebGL 1 is not supported since r163.`);w=n.getContextAttributes().alpha}else w=l;let T=C,E=new Set([x,b,v]),D=new Set([o,c,s,p,d,f]),O=new Uint32Array(4),A=new Int32Array(4),j={textures:[],min:[],max:[],resolution:[]},M=null,N=null,P=[],ee=[],ne=null;this.domElement=t,this.debug={checkShaderErrors:!0,diagnostics:{keywords:!1},onShaderError:null},this.autoClear=!0,this.autoClearColor=!0,this.autoClearDepth=!0,this.autoClearStencil=!0,this.sortObjects=!0,this.clippingPlanes=[],this.localClippingEnabled=!1,this.toneMapping=0,this.toneMappingExposure=1,this.transmissionResolutionScale=1;let F=this,re=!1,ae=null,I=null,z=null,ce=null;this._outputColorSpace=k;let B=0,le=0,ue=null,de=-1,fe=null,pe=new Qe,V=new Qe,me=null,he=new q(0),ge=0,_e=t.width,ve=t.height,ye=1,be=null,xe=null,Se=new Qe(0,0,_e,ve),Ce=new Qe(0,0,_e,ve),we=!1,Te=new Rr,Ee=new Br,De=!1,Oe=!1,ke=new rt,Ae=new W,je=new Qe,Me={background:null,fog:null,environment:null,overrideMaterial:null,isScene:!0},Ne=!1;function Pe(){return ue===null?ye:1}let H=n;function U(e,n){return t.getContext(e,n)}let Fe,Ie,Le,Re,ze,G,Be,Ve,Ue,We,Ge,K,Ke,qe,Je,Ye,Xe,Ze,$e,tt,nt,it,at;try{let e={alpha:!0,depth:r,stencil:i,antialias:m,premultipliedAlpha:h,preserveDrawingBuffer:g,powerPreference:_,failIfMajorPerformanceCaveat:y};if(`setAttribute`in t&&t.setAttribute(`data-engine`,`three.js r187`),t.addEventListener(`webglcontextlost`,ct,!1),t.addEventListener(`webglcontextrestored`,lt,!1),t.addEventListener(`webglcontextcreationerror`,ut,!1),H===null){let t=`webgl2`;if(H=U(t,e),H===null)throw U(t)?Error(`THREE.WebGLRenderer: Error creating WebGL context with your selected attributes.`):Error(`THREE.WebGLRenderer: Error creating WebGL context.`)}ot()}catch(e){throw t.removeEventListener(`webglcontextlost`,ct,!1),t.removeEventListener(`webglcontextrestored`,lt,!1),t.removeEventListener(`webglcontextcreationerror`,ut,!1),R(`WebGLRenderer: `+e.message),e}function ot(){Fe=new zo(H),Fe.init(),nt=new sl(H,Fe),Ie=new yo(H,Fe,e,nt),Le=new al(H,Fe),Ie.reversedDepthBuffer&&S&&Le.buffers.depth.setReversed(!0),I=H.createFramebuffer(),z=H.createFramebuffer(),ce=H.createFramebuffer(),Re=new Ho(H),ze=new zc,G=new ol(H,Fe,Le,ze,Ie,nt,Re),Be=new Ro(F),Ve=new lo(H),it=new _o(H,Ve),Ue=new Bo(H,Ve,Re,it),We=new Wo(H,Ue,Ve,it,Re),Ze=new Uo(H,Ie,G),Je=new bo(ze),Ge=new Rc(F,Be,Fe,Ie,it,Je),K=new ml(F,ze),Ke=new Uc,qe=new Xc(Fe),Xe=new go(F,Be,Le,We,w,h),Ye=new il(F,We,Ie),at=new hl(H,Re,Ie,Le),$e=new vo(H,Fe,Re),tt=new Vo(H,Fe,Re),Re.programs=Ge.programs,F.capabilities=Ie,F.extensions=Fe,F.properties=ze,F.renderLists=Ke,F.shadowMap=Ye,F.state=Le,F.info=Re}T!==1009&&(ne=new Ko(T,t.width,t.height,m,r,i));let st=new dl(F,H);this.xr=st,this.getContext=function(){return H},this.getContextAttributes=function(){return H.getContextAttributes()},this.forceContextLoss=function(){let e=Fe.get(`WEBGL_lose_context`);e&&e.loseContext()},this.forceContextRestore=function(){let e=Fe.get(`WEBGL_lose_context`);e&&e.restoreContext()},this.getPixelRatio=function(){return ye},this.setPixelRatio=function(e){e!==void 0&&(ye=e,this.setSize(_e,ve,!1))},this.getSize=function(e){return e.set(_e,ve)},this.setSize=function(e,n,r=!0){st.isPresenting?L(`WebGLRenderer: Can't change size while VR device is presenting.`):(_e=e,ve=n,t.width=Math.floor(e*ye),t.height=Math.floor(n*ye),r===!0&&(t.style.width=e+`px`,t.style.height=n+`px`),ne!==null&&ne.setSize(t.width,t.height),this.setViewport(0,0,e,n))},this.getDrawingBufferSize=function(e){return e.set(_e*ye,ve*ye).floor()},this.setDrawingBufferSize=function(e,n,r){_e=e,ve=n,ye=r,t.width=Math.floor(e*r),t.height=Math.floor(n*r),this.setViewport(0,0,e,n)},this.setEffects=function(e){if(T===1009)R(`WebGLRenderer: setEffects() requires outputBufferType set to HalfFloatType or FloatType.`);else{if(e){for(let t=0;t<e.length;t++)if(e[t].isOutputPass===!0){L(`WebGLRenderer: OutputPass is not needed in setEffects(). Tone mapping and color space conversion are applied automatically.`);break}}ne.setEffects(e||[])}},this.getCurrentViewport=function(e){return e.copy(pe)},this.getViewport=function(e){return e.copy(Se)},this.setViewport=function(e,t,n,r){e.isVector4?Se.set(e.x,e.y,e.z,e.w):Se.set(e,t,n,r),Le.viewport(pe.copy(Se).multiplyScalar(Pe()).round())},this.getScissor=function(e){return e.copy(Ce)},this.setScissor=function(e,t,n,r){e.isVector4?Ce.set(e.x,e.y,e.z,e.w):Ce.set(e,t,n,r),Le.scissor(V.copy(Ce).multiplyScalar(Pe()).round())},this.getScissorTest=function(){return we},this.setScissorTest=function(e){Le.setScissorTest(we=e)},this.setOpaqueSort=function(e){be=e},this.setTransparentSort=function(e){xe=e},this.getClearColor=function(e){return e.copy(Xe.getClearColor())},this.setClearColor=function(){Xe.setClearColor(...arguments)},this.getClearAlpha=function(){return Xe.getClearAlpha()},this.setClearAlpha=function(){Xe.setClearAlpha(...arguments)},this.clear=function(e=!0,t=!0,n=!0){let r=0;if(e){let e=!1;if(ue!==null){let t=ue.texture.format;e=E.has(t)}if(e){let e=ue.texture.type,t=D.has(e),n=Xe.getClearColor(),r=Xe.getClearAlpha(),i=n.r,a=n.g,o=n.b;t?(O[0]=i,O[1]=a,O[2]=o,O[3]=r,H.clearBufferuiv(H.COLOR,0,O)):(A[0]=i,A[1]=a,A[2]=o,A[3]=r,H.clearBufferiv(H.COLOR,0,A))}else r|=H.COLOR_BUFFER_BIT}t&&(r|=H.DEPTH_BUFFER_BIT,this.state.buffers.depth.setMask(!0)),n&&(r|=H.STENCIL_BUFFER_BIT,this.state.buffers.stencil.setMask(0xffffffff)),r!==0&&H.clear(r)},this.clearColor=function(){this.clear(!0,!1,!1)},this.clearDepth=function(){this.clear(!1,!0,!1)},this.clearStencil=function(){this.clear(!1,!1,!0)},this.setNodesHandler=function(e){e.setRenderer(this),ae=e},this.dispose=function(){t.removeEventListener(`webglcontextlost`,ct,!1),t.removeEventListener(`webglcontextrestored`,lt,!1),t.removeEventListener(`webglcontextcreationerror`,ut,!1),Xe.dispose(),Ke.dispose(),qe.dispose(),G.dispose(),ze.dispose(),Be.dispose(),We.dispose(),Ue.dispose(),it.dispose(),at.dispose(),Ge.dispose(),st.dispose(),st.removeEventListener(`sessionstart`,_t),st.removeEventListener(`sessionend`,vt),yt.stop()};function ct(e){e.preventDefault(),oe(`WebGLRenderer: Context Lost.`),re=!0}function lt(){oe(`WebGLRenderer: Context Restored.`),re=!1;let e=Re.autoReset,t=Ye.enabled,n=Ye.autoUpdate,r=Ye.needsUpdate,i=Ye.type;ot(),Re.autoReset=e,Ye.enabled=t,Ye.autoUpdate=n,Ye.needsUpdate=r,Ye.type=i}function ut(e){R(`WebGLRenderer: A WebGL context could not be created. Reason: `,e.statusMessage)}function dt(e){let t=e.target;t.removeEventListener(`dispose`,dt),ft(t)}function ft(e){pt(e),ze.remove(e)}function pt(e){let t=ze.get(e).programs;t!==void 0&&(t.forEach(function(e){Ge.releaseProgram(e)}),e.isShaderMaterial&&Ge.releaseShaderCache(e))}this.renderBufferDirect=function(e,t,n,r,i,a){t===null&&(t=Me);let o=i.isMesh&&i.matrixWorld.determinantAffine()<0,s=At(e,t,n,r,i);Le.setMaterial(r,o);let c=n.index,l=1;if(r.wireframe===!0){if(c=Ue.getWireframeAttribute(n),c===void 0)return;l=2}let u=n.drawRange,d=n.attributes.position,f=u.start*l,p=(u.start+u.count)*l;a!==null&&(f=Math.max(f,a.start*l),p=Math.min(p,(a.start+a.count)*l)),c===null?d!=null&&(f=Math.max(f,0),p=Math.min(p,d.count)):(f=Math.max(f,0),p=Math.min(p,c.count));let m=p-f;if(m<0||m===1/0)return;it.setup(i,r,s,n,c);let h,g=$e;if(c!==null&&(h=Ve.get(c),g=tt,g.setIndex(h)),i.isMesh)r.wireframe===!0?(Le.setLineWidth(r.wireframeLinewidth*Pe()),g.setMode(H.LINES)):g.setMode(H.TRIANGLES);else if(i.isLine){let e=r.linewidth;e===void 0&&(e=1),Le.setLineWidth(e*Pe()),i.isLineSegments?g.setMode(H.LINES):i.isLineLoop?g.setMode(H.LINE_LOOP):g.setMode(H.LINE_STRIP)}else i.isPoints?g.setMode(H.POINTS):i.isSprite&&g.setMode(H.TRIANGLES);if(i.isBatchedMesh){if(Fe.get(`WEBGL_multi_draw`))g.renderMultiDraw(i._multiDrawStarts,i._multiDrawCounts,i._multiDrawCount);else{let e=i._multiDrawStarts,t=i._multiDrawCounts,n=i._multiDrawCount,a=c?Ve.get(c).bytesPerElement:1,o=ze.get(r).currentProgram.getUniforms();for(let r=0;r<n;r++)o.setValue(H,`_gl_DrawID`,r),g.render(e[r]/a,t[r])}}else if(i.isInstancedMesh)g.renderInstances(f,m,i.count);else if(n.isInstancedBufferGeometry){let e=n._maxInstanceCount===void 0?1/0:n._maxInstanceCount,t=Math.min(n.instanceCount,e);g.renderInstances(f,m,t)}else g.render(f,m)};function mt(e,t,n,r){ae!==null&&e.isNodeMaterial&&ae.setObject(r,e),De===!0&&Je.setState(e,n,!1),e.transparent===!0&&e.side===2&&e.forceSinglePass===!1?(e.side=1,e.needsUpdate=!0,Et(e,t,r),e.side=0,e.needsUpdate=!0,Et(e,t,r),e.side=2):Et(e,t,r)}this.compile=function(e,t,n=null){n===null&&(n=e),ae!==null&&ae.renderStart(e,t,n),N=qe.get(n),N.init(t),ee.push(N),n.traverseVisible(function(e){e.isLight&&e.layers.test(t.layers)&&(N.pushLight(e),e.castShadow&&N.pushShadow(e))}),e!==n&&e.traverseVisible(function(e){e.isLight&&e.layers.test(t.layers)&&(N.pushLight(e),e.castShadow&&N.pushShadow(e))}),N.setupLights(),ae!==null&&ae.updateLights(N.state.lightsArray),Oe=this.localClippingEnabled,De=Je.init(this.clippingPlanes,Oe),De===!0&&Je.setGlobalState(this.clippingPlanes,t),ae!==null&&Ye.render(N.state.shadowsArray,n,t);let r=new Set;return e.traverse(function(e){if(!(e.isMesh||e.isPoints||e.isLine||e.isSprite))return;let i=e.material;if(i){if(Array.isArray(i))for(let a=0;a<i.length;a++){let o=i[a];mt(o,n,t,e),r.add(o)}else mt(i,n,t,e),r.add(i)}}),N=ee.pop(),ae!==null&&ae.renderEnd(),r},this.compileAsync=function(e,t,n=null){let r=this.compile(e,t,n);return new Promise(t=>{function n(){r.forEach(function(e){let t=ze.get(e).currentProgram;(t===void 0||t.isReady())&&r.delete(e)}),r.size===0?t(e):setTimeout(n,10)}Fe.get(`KHR_parallel_shader_compile`)===null?setTimeout(n,10):n()})};let ht=null;function gt(e){ht&&ht(e)}function _t(){yt.stop()}function vt(){yt.start()}let yt=new co;yt.setAnimationLoop(gt),typeof self<`u`&&yt.setContext(self),this.setAnimationLoop=function(e){ht=e,st.setAnimationLoop(e),e===null?yt.stop():yt.start()},st.addEventListener(`sessionstart`,_t),st.addEventListener(`sessionend`,vt),this.render=function(e,t){if(t!==void 0&&t.isCamera!==!0){R(`WebGLRenderer.render: camera is not an instance of THREE.Camera.`);return}if(re===!0)return;ae!==null&&ae.renderStart(e,t);let n=st.enabled===!0&&st.isPresenting===!0,r=ne!==null&&(ue===null||n)&&ne.begin(F,ue);if(e.matrixWorldAutoUpdate===!0&&e.updateMatrixWorld(),t.parent===null&&t.matrixWorldAutoUpdate===!0&&t.updateMatrixWorld(),st.enabled===!0&&st.isPresenting===!0&&(ne===null||ne.isCompositing()===!1)&&(st.cameraAutoUpdate===!0&&st.updateCamera(t),t=st.getCamera()),e.isScene===!0&&e.onBeforeRender(F,e,t,ue),N=qe.get(e,ee.length),N.init(t),N.state.textureUnits=G.getTextureUnits(),ee.push(N),ke.multiplyMatrices(t.projectionMatrix,t.matrixWorldInverse),t.isArrayCamera?Ee.setFromArrayCamera(t):Te.setFromProjectionMatrix(ke,te,t.reversedDepth),Oe=this.localClippingEnabled,De=Je.init(this.clippingPlanes,Oe),M=Ke.get(e,P.length),M.init(),P.push(M),this.info.render.frame++,st.enabled===!0&&st.isPresenting===!0){let e=F.xr.getDepthSensingMesh();e!==null&&bt(e,t,-1/0,F.sortObjects)}bt(e,t,0,F.sortObjects),M.finish(),ae!==null&&ae.updateLights(N.state.lightsArray),F.sortObjects===!0&&M.sort(be,xe),Ne=st.enabled===!1||st.isPresenting===!1||st.hasDepthSensing()===!1,Ne&&Xe.addToRenderList(M,e),this.info.autoReset===!0&&this.info.reset(),De===!0&&Je.beginShadows();let i=N.state.shadowsArray;if(Ye.render(i,e,t),De===!0&&Je.endShadows(),(r&&ne.hasRenderPass())===!1){let n=M.opaque,r=M.transmissive;if(N.setupLights(),t.isArrayCamera){let i=t.cameras;if(r.length>0)for(let t=0,a=i.length;t<a;t++)St(n,r,e,i[t]);Ne&&Xe.render(e);for(let t=0,n=i.length;t<n;t++){let n=i[t];xt(M,e,n,n.viewport)}}else r.length>0&&St(n,r,e,t),Ne&&Xe.render(e),xt(M,e,t)}ue!==null&&le===0&&(G.updateMultisampleRenderTarget(ue),G.updateRenderTargetMipmap(ue)),r&&ne.end(F),e.isScene===!0&&e.onAfterRender(F,e,t),it.resetDefaultState(),de=-1,fe=null,ee.pop(),ee.length>0?(N=ee[ee.length-1],G.setTextureUnits(N.state.textureUnits),De===!0&&Je.setGlobalState(F.clippingPlanes,N.state.camera)):N=null,P.pop(),M=P.length>0?P[P.length-1]:null,ae!==null&&ae.renderEnd()};function bt(e,t,n,r){if(e.visible===!1)return;if(e.layers.test(t.layers)){if(e.isGroup)n=e.renderOrder;else if(e.isLOD)e.autoUpdate===!0&&e.update(t);else if(e.isLight)N.pushLight(e),e.castShadow&&N.pushShadow(e);else if(e.isSprite){let i=t.isArrayCamera?Ee:Te;if(!e.frustumCulled||e.intersectsFrustum(i)){r&&je.setFromMatrixPosition(e.matrixWorld).applyMatrix4(ke);let i=We.update(e),a=e.material;a.visible&&M.push(e,i,a,n,je.z,null,t)}}else if(e.isMesh||e.isLine||e.isPoints){let i=t.isArrayCamera?Ee:Te;if(!e.frustumCulled||e.intersectsFrustum(i)){let i=We.update(e),a=e.material;if(r&&(e.boundingSphere===void 0?(i.boundingSphere===null&&i.computeBoundingSphere(),je.copy(i.boundingSphere.center)):(e.boundingSphere===null&&e.computeBoundingSphere(),je.copy(e.boundingSphere.center)),je.applyMatrix4(e.matrixWorld).applyMatrix4(ke)),Array.isArray(a)){let r=i.groups;for(let o=0,s=r.length;o<s;o++){let s=r[o],c=a[s.materialIndex];c&&c.visible&&M.push(e,i,c,n,je.z,s,t)}}else a.visible&&M.push(e,i,a,n,je.z,null,t)}}}let i=e.children;for(let e=0,a=i.length;e<a;e++)bt(i[e],t,n,r)}function xt(e,t,n,r){let{opaque:i,transmissive:a,transparent:o}=e;N.setupLightsView(n),De===!0&&Je.setGlobalState(F.clippingPlanes,n),r&&Le.viewport(pe.copy(r)),i.length>0&&Ct(i,t,n),a.length>0&&Ct(a,t,n),o.length>0&&Ct(o,t,n),Le.buffers.depth.setTest(!0),Le.buffers.depth.setMask(!0),Le.buffers.color.setMask(!0),Le.setPolygonOffset(!1)}function St(e,t,n,r){if((n.isScene===!0?n.overrideMaterial:null)!==null)return;if(N.state.transmissionRenderTarget[r.id]===void 0){let e=Fe.has(`EXT_color_buffer_half_float`)||Fe.has(`EXT_color_buffer_float`);N.state.transmissionRenderTarget[r.id]=new et(1,1,{generateMipmaps:!0,type:e?u:o,minFilter:a,samples:Math.max(4,Ie.samples),stencilBuffer:i,resolveDepthBuffer:!1,resolveStencilBuffer:!1,storeMultisampledDepthBuffer:!1,storeMultisampledStencilBuffer:!1,colorSpace:He.workingColorSpace})}let s=N.state.transmissionRenderTarget[r.id],c=r.viewport||pe;s.setSize(c.z*F.transmissionResolutionScale,c.w*F.transmissionResolutionScale);let l=F.getRenderTarget(),d=F.getActiveCubeFace(),f=F.getActiveMipmapLevel();F.setRenderTarget(s),F.getClearColor(he),ge=F.getClearAlpha(),ge<1&&F.setClearColor(0xffffff,.5),F.clear(),Ne&&Xe.render(n);let p=F.toneMapping;F.toneMapping=0;let m=r.viewport;if(r.viewport!==void 0&&(r.viewport=void 0),N.setupLightsView(r),De===!0&&Je.setGlobalState(F.clippingPlanes,r),Ct(e,n,r),G.updateMultisampleRenderTarget(s),G.updateRenderTargetMipmap(s),Fe.has(`WEBGL_multisampled_render_to_texture`)===!1){let e=!1;for(let i=0,a=t.length;i<a;i++){let{object:a,geometry:o,material:s,group:c}=t[i];if(s.side===2&&a.layers.test(r.layers)){let t=s.side;s.side=1,s.needsUpdate=!0,wt(a,n,r,o,s,c),s.side=t,s.needsUpdate=!0,e=!0}}e===!0&&(G.updateMultisampleRenderTarget(s),G.updateRenderTargetMipmap(s))}F.setRenderTarget(l,d,f),F.setClearColor(he,ge),m!==void 0&&(r.viewport=m),F.toneMapping=p}function Ct(e,t,n){let r=t.isScene===!0?t.overrideMaterial:null;for(let i=0,a=e.length;i<a;i++){let a=e[i],{object:o,geometry:s,group:c}=a,l=a.material;l.allowOverride===!0&&r!==null&&(l=r),o.layers.test(n.layers)&&wt(o,t,n,s,l,c)}}function wt(e,t,n,r,i,a){ae!==null&&i.isNodeMaterial&&ae.setObject(e,i),e.onBeforeRender(F,t,n,r,i,a),e.modelViewMatrix.multiplyMatrices(n.matrixWorldInverse,e.matrixWorld),e.normalMatrix.getNormalMatrix(e.modelViewMatrix),i.onBeforeRender(F,t,n,r,e,a),i.transparent===!0&&i.side===2&&i.forceSinglePass===!1?(i.side=1,i.needsUpdate=!0,F.renderBufferDirect(n,t,r,i,e,a),i.side=0,i.needsUpdate=!0,F.renderBufferDirect(n,t,r,i,e,a),i.side=2):F.renderBufferDirect(n,t,r,i,e,a),e.onAfterRender(F,t,n,r,i,a)}function Tt(e){let t=0;for(let n of e)n.texture!==null&&t++;return t}function Et(e,t,n){t.isScene!==!0&&(t=Me);let r=ze.get(e),i=N.state.lights,a=N.state.shadowsArray,o=i.state.version,s=Ge.getParameters(e,i.state,a,t,n,N.state.lightProbeGridArray),c=Ge.getProgramCacheKey(s),l=r.programs;r.environment=e.isMeshStandardMaterial||e.isMeshLambertMaterial||e.isMeshPhongMaterial?t.environment:null,r.fog=t.fog;let u=e.isMeshStandardMaterial||e.isMeshLambertMaterial&&!e.envMap||e.isMeshPhongMaterial&&!e.envMap;r.envMap=Be.get(e.envMap||r.environment,u),r.envMapRotation=r.environment!==null&&e.envMap===null?t.environmentRotation:e.envMapRotation,l===void 0&&(e.addEventListener(`dispose`,dt),l=new Map,r.programs=l,r.programVariants=new Map);let d=l.get(c);if(d!==void 0){if(r.currentProgram===d&&r.lightsStateVersion===o)return kt(e,s),d}else s.uniforms=Ge.getUniforms(e),ae!==null&&e.isNodeMaterial&&ae.build(e,n,s),e.onBeforeCompile(s,F),d=Ge.acquireProgram(s,c),l.set(c,d),r.uniforms=s.uniforms;let f=r.uniforms;return(!e.isShaderMaterial&&!e.isRawShaderMaterial||e.clipping===!0)&&(f.clippingPlanes=Je.uniform),kt(e,s),r.needsLights=Mt(e),r.lightsStateVersion=o,r.needsLights&&(f.ambientLightColor.value=i.state.ambient,f.lightProbe.value=i.state.probe,f.sunLights.value=i.state.sun,f.sunLightShadows.value=i.state.sunShadow,f.directionalLights.value=i.state.directional,f.directionalLightShadows.value=i.state.directionalShadow,f.spotLights.value=i.state.spot,f.spotLightShadows.value=i.state.spotShadow,f.rectAreaLights.value=i.state.rectArea,f.ltc_1.value=i.state.rectAreaLTC1,f.ltc_2.value=i.state.rectAreaLTC2,f.pointLights.value=i.state.point,f.pointLightShadows.value=i.state.pointShadow,f.hemisphereLights.value=i.state.hemi,f.sunShadowMatrix.value=i.state.sunShadowMatrix,f.sunShadowCascade.value=i.state.sunShadowCascade,f.directionalShadowMatrix.value=i.state.directionalShadowMatrix,f.spotLightMatrix.value=i.state.spotLightMatrix,f.spotLightMap.value=i.state.spotLightMap,f.pointShadowMatrix.value=i.state.pointShadowMatrix),r.numLightProbeGrids=Tt(N.state.lightProbeGridArray),r.currentProgram=d,r.uniformsList=null,d}function Dt(e,t,n,r,i){let a=ze.get(e),o=a.currentProgram.id+`,`+r+`,`+i,s=a.programVariants.get(o);return s===void 0?(s=Et(e,t,n),a.programVariants.set(o,s)):(a.currentProgram=s,a.uniformsList=null,a.outputColorSpace=r,a.toneMapping=i),s}function Ot(e){if(e.uniformsList===null){let t=e.currentProgram.getUniforms();e.uniformsList=tc.seqWithValue(t.seq,e.uniforms)}return e.uniformsList}function kt(e,t){let n=ze.get(e);n.outputColorSpace=t.outputColorSpace,n.batching=t.batching,n.batchingColor=t.batchingColor,n.instancing=t.instancing,n.instancingColor=t.instancingColor,n.instancingMorph=t.instancingMorph,n.skinning=t.skinning,n.morphTargets=t.morphTargets,n.morphNormals=t.morphNormals,n.morphColors=t.morphColors,n.morphTargetsCount=t.morphTargetsCount,n.numClippingPlanes=t.numClippingPlanes,n.numIntersection=t.numClipIntersection,n.vertexAlphas=t.vertexAlphas,n.vertexTangents=t.vertexTangents,n.toneMapping=t.toneMapping}function At(e,t,n,r,i){t.isScene!==!0&&(t=Me),G.resetTextureUnits();let a=t.fog,o=r.isMeshStandardMaterial||r.isMeshLambertMaterial||r.isMeshPhongMaterial?t.environment:null,s=ue===null?F.outputColorSpace:ue.isXRRenderTarget===!0?ue.texture.colorSpace:He.workingColorSpace,c=r.isMeshStandardMaterial||r.isMeshLambertMaterial&&!r.envMap||r.isMeshPhongMaterial&&!r.envMap,l=Be.get(r.envMap||o,c),u=r.vertexColors===!0&&!!n.attributes.color&&n.attributes.color.itemSize===4,d=!!n.attributes.tangent&&(!!r.normalMap||r.anisotropy>0),f=!!n.morphAttributes.position,p=!!n.morphAttributes.normal,m=!!n.morphAttributes.color,h=0;r.toneMapped&&(ue===null||ue.isXRRenderTarget===!0)&&(h=F.toneMapping);let g=n.morphAttributes.position||n.morphAttributes.normal||n.morphAttributes.color,_=g===void 0?0:g.length,v=ze.get(r),y=N.state.lights;if(De===!0&&(Oe===!0||e!==fe)){let t=e===fe&&r.id===de;Je.setState(r,e,t)}let b=!1,x=!1;r.version===v.__version?v.needsLights&&v.lightsStateVersion!==y.state.version||i.isBatchedMesh&&v.batching===!1||!i.isBatchedMesh&&v.batching===!0||i.isBatchedMesh&&v.batchingColor===!0&&i._colorsTexture===null||i.isBatchedMesh&&v.batchingColor===!1&&i._colorsTexture!==null||i.isInstancedMesh&&v.instancing===!1||!i.isInstancedMesh&&v.instancing===!0||i.isSkinnedMesh&&v.skinning===!1||!i.isSkinnedMesh&&v.skinning===!0||i.isInstancedMesh&&v.instancingColor===!0&&i.instanceColor===null||i.isInstancedMesh&&v.instancingColor===!1&&i.instanceColor!==null||i.isInstancedMesh&&v.instancingMorph===!0&&i.morphTexture===null||i.isInstancedMesh&&v.instancingMorph===!1&&i.morphTexture!==null?b=!0:v.envMap===l?r.fog===!0&&v.fog!==a||v.numClippingPlanes!==void 0&&(v.numClippingPlanes!==Je.numPlanes||v.numIntersection!==Je.numIntersection)?b=!0:v.vertexAlphas===u&&v.vertexTangents===d&&v.morphTargets===f&&v.morphNormals===p&&v.morphColors===m&&v.morphTargetsCount===_&&v.numLightProbeGrids===Tt(N.state.lightProbeGridArray)?(v.outputColorSpace!==s||v.toneMapping!==h)&&(x=!0):b=!0:b=!0:(b=!0,v.__version=r.version);let S=v.currentProgram;(b===!0||x===!0)&&(S=x===!0?Dt(r,t,i,s,h):Et(r,t,i),ae&&r.isNodeMaterial&&ae.onUpdateProgram(r,S,v));let C=!1,w=!1,T=!1,E=S.getUniforms(),D=v.uniforms;if(Le.useProgram(S.program)&&(C=!0,w=!0,T=!0),r.id!==de&&(de=r.id,w=!0),C||fe!==e){Le.buffers.depth.getReversed()&&e.reversedDepth!==!0&&(e._reversedDepth=!0,e.updateProjectionMatrix()),E.setValue(H,`projectionMatrix`,e.projectionMatrix),E.setValue(H,`viewMatrix`,e.matrixWorldInverse);let t=E.map.cameraPosition;t!==void 0&&t.setValue(H,Ae.setFromMatrixPosition(e.matrixWorld)),Ie.logarithmicDepthBuffer&&E.setValue(H,`logDepthBufFC`,2/(Math.log(e.far+1)/Math.LN2)),(r.isMeshPhongMaterial||r.isMeshToonMaterial||r.isMeshLambertMaterial||r.isMeshBasicMaterial||r.isMeshStandardMaterial||r.isShaderMaterial)&&E.setValue(H,`isOrthographic`,e.isOrthographicCamera===!0),fe!==e&&(fe=e,w=!0,T=!0)}if(v.needsLights&&(y.state.sunShadowMap.length>0&&E.setValue(H,`sunShadowMap`,y.state.sunShadowMap,G),y.state.directionalShadowMap.length>0&&E.setValue(H,`directionalShadowMap`,y.state.directionalShadowMap,G),y.state.spotShadowMap.length>0&&E.setValue(H,`spotShadowMap`,y.state.spotShadowMap,G),y.state.pointShadowMap.length>0&&E.setValue(H,`pointShadowMap`,y.state.pointShadowMap,G)),i.isSkinnedMesh){E.setOptional(H,i,`bindMatrix`),E.setOptional(H,i,`bindMatrixInverse`);let e=i.skeleton;e&&(e.boneTexture===null&&e.computeBoneTexture(),E.setValue(H,`boneTexture`,e.boneTexture,G))}i.isBatchedMesh&&(E.setOptional(H,i,`batchingTexture`),E.setValue(H,`batchingTexture`,i._matricesTexture,G),E.setOptional(H,i,`batchingIdTexture`),E.setValue(H,`batchingIdTexture`,i._indirectTexture,G),E.setOptional(H,i,`batchingColorTexture`),i._colorsTexture!==null&&E.setValue(H,`batchingColorTexture`,i._colorsTexture,G));let O=n.morphAttributes;if((O.position!==void 0||O.normal!==void 0||O.color!==void 0)&&Ze.update(i,n,S),(w||v.receiveShadow!==i.receiveShadow)&&(v.receiveShadow=i.receiveShadow,E.setValue(H,`receiveShadow`,i.receiveShadow)),(r.isMeshStandardMaterial||r.isMeshLambertMaterial||r.isMeshPhongMaterial)&&r.envMap===null&&t.environment!==null&&(D.envMapIntensity.value=t.environmentIntensity),D.dfgLUT!==void 0&&(D.dfgLUT.value=vl()),w){if(E.setValue(H,`toneMappingExposure`,F.toneMappingExposure),v.needsLights&&jt(D,T),a&&r.fog===!0&&K.refreshFogUniforms(D,a),K.refreshMaterialUniforms(D,r,ye,ve,N.state.transmissionRenderTarget[e.id]),v.needsLights&&v.numLightProbeGrids>0){let e=j,t=0;for(let n of N.state.lightProbeGridArray)n.texture!==null&&(e.textures[t]=n.texture,e.min[t]=n.boundingBox.min,e.max[t]=n.boundingBox.max,e.resolution[t]=n.resolution,t++);for(let n in e)e[n].length=t;D.probesSH.value=e.textures,D.probesMin.value=e.min,D.probesMax.value=e.max,D.probesResolution.value=e.resolution}tc.upload(H,Ot(v),D,G)}if(r.isShaderMaterial&&r.uniformsNeedUpdate===!0&&(tc.upload(H,Ot(v),D,G),r.uniformsNeedUpdate=!1),r.isSpriteMaterial&&E.setValue(H,`center`,i.center),E.setValue(H,`modelViewMatrix`,i.modelViewMatrix),E.setValue(H,`normalMatrix`,i.normalMatrix),E.setValue(H,`modelMatrix`,i.matrixWorld),r.uniformsGroups!==void 0){let e=r.uniformsGroups;for(let t=0,n=e.length;t<n;t++){let n=e[t];at.update(n,S),at.bind(n,S)}}return S}function jt(e,t){e.ambientLightColor.needsUpdate=t,e.lightProbe.needsUpdate=t,e.sunLights.needsUpdate=t,e.sunLightShadows.needsUpdate=t,e.directionalLights.needsUpdate=t,e.directionalLightShadows.needsUpdate=t,e.pointLights.needsUpdate=t,e.pointLightShadows.needsUpdate=t,e.spotLights.needsUpdate=t,e.spotLightShadows.needsUpdate=t,e.rectAreaLights.needsUpdate=t,e.hemisphereLights.needsUpdate=t}function Mt(e){return e.isMeshLambertMaterial||e.isMeshToonMaterial||e.isMeshPhongMaterial||e.isMeshStandardMaterial||e.isShadowMaterial||e.isShaderMaterial&&e.lights===!0}this.getActiveCubeFace=function(){return B},this.getActiveMipmapLevel=function(){return le},this.getRenderTarget=function(){return ue},this.setRenderTargetTextures=function(e,t,n){let r=ze.get(e);r.__autoAllocateDepthBuffer=e.resolveDepthBuffer===!1,r.__autoAllocateDepthBuffer===!1&&(r.__useRenderToTexture=!1),ze.get(e.texture).__webglTexture=t,ze.get(e.depthTexture).__webglTexture=r.__autoAllocateDepthBuffer?void 0:n,r.__hasExternalTextures=!0},this.setRenderTargetFramebuffer=function(e,t){let n=ze.get(e);n.__webglFramebuffer=t,n.__useDefaultFramebuffer=t===void 0},this.setRenderTarget=function(e,t=0,n=0){ue=e,B=t,le=n;let r=null,i=!1,a=!1;if(e){let o=ze.get(e);if(o.__useDefaultFramebuffer!==void 0){Le.bindFramebuffer(H.FRAMEBUFFER,o.__webglFramebuffer),pe.copy(e.viewport),V.copy(e.scissor),me=e.scissorTest,Le.viewport(pe),Le.scissor(V),Le.setScissorTest(me),de=-1;return}if(o.__webglFramebuffer===void 0)G.setupRenderTarget(e);else if(o.__hasExternalTextures)G.rebindTextures(e,ze.get(e.texture).__webglTexture,ze.get(e.depthTexture).__webglTexture);else if(e.depthBuffer){let t=e.depthTexture;if(o.__boundDepthTexture!==t){if(t!==null&&ze.has(t)&&(e.width!==t.image.width||e.height!==t.image.height))throw Error(`THREE.WebGLRenderer: Attached DepthTexture is initialized to the incorrect size.`);G.setupDepthRenderbuffer(e)}}let s=e.texture;(s.isData3DTexture||s.isDataArrayTexture||s.isCompressedArrayTexture)&&(a=!0);let c=ze.get(e).__webglFramebuffer;e.isWebGLCubeRenderTarget?(r=Array.isArray(c[t])?c[t][n]:c[t],i=!0):r=e.samples>0&&G.useMultisampledRTT(e)===!1?ze.get(e).__webglMultisampledFramebuffer:Array.isArray(c)?c[n]:c,pe.copy(e.viewport),V.copy(e.scissor),me=e.scissorTest}else pe.copy(Se).multiplyScalar(ye).floor(),V.copy(Ce).multiplyScalar(ye).floor(),me=we;if(n!==0&&(r=I),Le.bindFramebuffer(H.FRAMEBUFFER,r)&&Le.drawBuffers(e,r),Le.viewport(pe),Le.scissor(V),Le.setScissorTest(me),i){let r=ze.get(e.texture);H.framebufferTexture2D(H.FRAMEBUFFER,H.COLOR_ATTACHMENT0,H.TEXTURE_CUBE_MAP_POSITIVE_X+t,r.__webglTexture,n)}else if(a){let r=t;for(let t=0;t<e.textures.length;t++){let i=ze.get(e.textures[t]);H.framebufferTextureLayer(H.FRAMEBUFFER,H.COLOR_ATTACHMENT0+t,i.__webglTexture,n,r)}}else if(e!==null&&n!==0){let t=ze.get(e.texture);H.framebufferTexture2D(H.FRAMEBUFFER,H.COLOR_ATTACHMENT0,H.TEXTURE_2D,t.__webglTexture,n)}de=-1};function Nt(e){let t=ze.get(e);return(t.__readFormat!==e.format||t.__readType!==e.type)&&(t.__readFormat=e.format,t.__readType=e.type,t.__formatReadable=Ie.textureFormatReadable(e.format),t.__typeReadable=Ie.textureTypeReadable(e.type)),t}this.readRenderTargetPixels=function(e,t,n,r,i,a,o,s=0){if(!(e&&e.isWebGLRenderTarget)){R(`WebGLRenderer.readRenderTargetPixels: renderTarget is not THREE.WebGLRenderTarget.`);return}let c=ze.get(e).__webglFramebuffer;if(e.isWebGLCubeRenderTarget&&o!==void 0&&(c=c[o],Array.isArray(c)&&(c=c[0])),c){Le.bindFramebuffer(H.FRAMEBUFFER,c);try{let o=e.textures[s],c=o.format,l=o.type;e.textures.length>1&&H.readBuffer(H.COLOR_ATTACHMENT0+s);let u=Nt(o);if(u.__formatReadable===!1){R(`WebGLRenderer.readRenderTargetPixels: renderTarget is not in RGBA or implementation defined format.`);return}if(u.__typeReadable===!1){R(`WebGLRenderer.readRenderTargetPixels: renderTarget is not in UnsignedByteType or implementation defined type.`);return}t>=0&&t<=e.width-r&&n>=0&&n<=e.height-i&&H.readPixels(t,n,r,i,nt.convert(c),nt.convert(l),a)}finally{let e=ue===null?null:ze.get(ue).__webglFramebuffer;Le.bindFramebuffer(H.FRAMEBUFFER,e)}}},this.readRenderTargetPixelsAsync=async function(e,t,n,r,i,a,o,s=0){if(!(e&&e.isWebGLRenderTarget))throw Error(`THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not THREE.WebGLRenderTarget.`);let c=ze.get(e).__webglFramebuffer;if(e.isWebGLCubeRenderTarget&&o!==void 0&&(c=c[o],Array.isArray(c)&&(c=c[0])),c){if(t>=0&&t<=e.width-r&&n>=0&&n<=e.height-i){Le.bindFramebuffer(H.FRAMEBUFFER,c);let o=e.textures[s],l=o.format,u=o.type;e.textures.length>1&&H.readBuffer(H.COLOR_ATTACHMENT0+s);let d=Nt(o);if(d.__formatReadable===!1)throw Error(`THREE.WebGLRenderer.readRenderTargetPixelsAsync: renderTarget is not in RGBA or implementation defined format.`);if(d.__typeReadable===!1)throw Error(`THREE.WebGLRenderer.readRenderTargetPixelsAsync: renderTarget is not in UnsignedByteType or implementation defined type.`);let f=H.createBuffer();H.bindBuffer(H.PIXEL_PACK_BUFFER,f),H.bufferData(H.PIXEL_PACK_BUFFER,a.byteLength,H.STREAM_READ),H.readPixels(t,n,r,i,nt.convert(l),nt.convert(u),0),H.bindBuffer(H.PIXEL_PACK_BUFFER,null);let p=ue===null?null:ze.get(ue).__webglFramebuffer;Le.bindFramebuffer(H.FRAMEBUFFER,p);let m=H.fenceSync(H.SYNC_GPU_COMMANDS_COMPLETE,0);return H.flush(),await se(H,m,4),H.bindBuffer(H.PIXEL_PACK_BUFFER,f),H.getBufferSubData(H.PIXEL_PACK_BUFFER,0,a),H.bindBuffer(H.PIXEL_PACK_BUFFER,null),H.deleteBuffer(f),H.deleteSync(m),a}throw Error(`THREE.WebGLRenderer.readRenderTargetPixelsAsync: requested read bounds are out of range.`)}},this.copyFramebufferToTexture=function(e,t=null,n=0){let r=2**-n,i=Math.floor(e.image.width*r),a=Math.floor(e.image.height*r),o=t===null?0:t.x,s=t===null?0:t.y;G.setTexture2D(e,0),H.copyTexSubImage2D(H.TEXTURE_2D,n,0,0,o,s,i,a),Le.unbindTexture()},this.copyTextureToTexture=function(e,t,n=null,r=null,i=0,a=0){let o,s,c,l,u,d,f,p,m,h=e.isCompressedTexture?e.mipmaps[a]:e.image;if(n!==null)o=n.max.x-n.min.x,s=n.max.y-n.min.y,c=n.isBox3?n.max.z-n.min.z:1,l=n.min.x,u=n.min.y,d=n.isBox3?n.min.z:0;else{let t=2**-i;o=Math.floor(h.width*t),s=Math.floor(h.height*t),c=e.isDataArrayTexture?h.depth:e.isData3DTexture?Math.floor(h.depth*t):1,l=0,u=0,d=0}r===null?(f=0,p=0,m=0):(f=r.x,p=r.y,m=r.z);let g=nt.convert(t.format),_=nt.convert(t.type),v;t.isData3DTexture?(G.setTexture3D(t,0),v=H.TEXTURE_3D):t.isDataArrayTexture||t.isCompressedArrayTexture?(G.setTexture2DArray(t,0),v=H.TEXTURE_2D_ARRAY):(G.setTexture2D(t,0),v=H.TEXTURE_2D),Le.activeTexture(H.TEXTURE0),Le.pixelStorei(H.UNPACK_FLIP_Y_WEBGL,t.flipY),Le.pixelStorei(H.UNPACK_PREMULTIPLY_ALPHA_WEBGL,t.premultiplyAlpha),Le.pixelStorei(H.UNPACK_ALIGNMENT,t.unpackAlignment);let y=Le.getParameter(H.UNPACK_ROW_LENGTH),b=Le.getParameter(H.UNPACK_IMAGE_HEIGHT),x=Le.getParameter(H.UNPACK_SKIP_PIXELS),S=Le.getParameter(H.UNPACK_SKIP_ROWS),C=Le.getParameter(H.UNPACK_SKIP_IMAGES);Le.pixelStorei(H.UNPACK_ROW_LENGTH,h.width),Le.pixelStorei(H.UNPACK_IMAGE_HEIGHT,h.height),Le.pixelStorei(H.UNPACK_SKIP_PIXELS,l),Le.pixelStorei(H.UNPACK_SKIP_ROWS,u),Le.pixelStorei(H.UNPACK_SKIP_IMAGES,d);let w=e.isDataArrayTexture||e.isData3DTexture,T=t.isDataArrayTexture||t.isData3DTexture;if(e.isDepthTexture){let n=ze.get(e),r=ze.get(t),h=ze.get(n.__renderTarget),g=ze.get(r.__renderTarget);Le.bindFramebuffer(H.READ_FRAMEBUFFER,h.__webglFramebuffer),Le.bindFramebuffer(H.DRAW_FRAMEBUFFER,g.__webglFramebuffer);for(let n=0;n<c;n++)w&&(H.framebufferTextureLayer(H.READ_FRAMEBUFFER,H.COLOR_ATTACHMENT0,ze.get(e).__webglTexture,i,d+n),H.framebufferTextureLayer(H.DRAW_FRAMEBUFFER,H.COLOR_ATTACHMENT0,ze.get(t).__webglTexture,a,m+n)),H.blitFramebuffer(l,u,l+o,u+s,f,p,f+o,p+s,H.DEPTH_BUFFER_BIT,H.NEAREST);Le.bindFramebuffer(H.READ_FRAMEBUFFER,null),Le.bindFramebuffer(H.DRAW_FRAMEBUFFER,null)}else if(i!==0||e.isRenderTargetTexture||ze.has(e)){let n=ze.get(e),r=ze.get(t);Le.bindFramebuffer(H.READ_FRAMEBUFFER,z),Le.bindFramebuffer(H.DRAW_FRAMEBUFFER,ce);for(let e=0;e<c;e++)w?H.framebufferTextureLayer(H.READ_FRAMEBUFFER,H.COLOR_ATTACHMENT0,n.__webglTexture,i,d+e):H.framebufferTexture2D(H.READ_FRAMEBUFFER,H.COLOR_ATTACHMENT0,H.TEXTURE_2D,n.__webglTexture,i),T?H.framebufferTextureLayer(H.DRAW_FRAMEBUFFER,H.COLOR_ATTACHMENT0,r.__webglTexture,a,m+e):H.framebufferTexture2D(H.DRAW_FRAMEBUFFER,H.COLOR_ATTACHMENT0,H.TEXTURE_2D,r.__webglTexture,a),i===0?T?H.copyTexSubImage3D(v,a,f,p,m+e,l,u,o,s):H.copyTexSubImage2D(v,a,f,p,l,u,o,s):H.blitFramebuffer(l,u,l+o,u+s,f,p,f+o,p+s,H.COLOR_BUFFER_BIT,H.NEAREST);Le.bindFramebuffer(H.READ_FRAMEBUFFER,null),Le.bindFramebuffer(H.DRAW_FRAMEBUFFER,null)}else T?e.isDataTexture||e.isData3DTexture?H.texSubImage3D(v,a,f,p,m,o,s,c,g,_,h.data):t.isCompressedArrayTexture?H.compressedTexSubImage3D(v,a,f,p,m,o,s,c,g,h.data):H.texSubImage3D(v,a,f,p,m,o,s,c,g,_,h):e.isDataTexture?H.texSubImage2D(H.TEXTURE_2D,a,f,p,o,s,g,_,h.data):e.isCompressedTexture?H.compressedTexSubImage2D(H.TEXTURE_2D,a,f,p,h.width,h.height,g,h.data):H.texSubImage2D(H.TEXTURE_2D,a,f,p,o,s,g,_,h);Le.pixelStorei(H.UNPACK_ROW_LENGTH,y),Le.pixelStorei(H.UNPACK_IMAGE_HEIGHT,b),Le.pixelStorei(H.UNPACK_SKIP_PIXELS,x),Le.pixelStorei(H.UNPACK_SKIP_ROWS,S),Le.pixelStorei(H.UNPACK_SKIP_IMAGES,C),a===0&&t.generateMipmaps===!0&&t.mipmapsAutoUpdate===!0&&H.generateMipmap(v),Le.unbindTexture()},this.initRenderTarget=function(e){ze.get(e).__webglFramebuffer===void 0&&G.setupRenderTarget(e)},this.initTexture=function(e){e.isCubeTexture?G.setTextureCube(e,0):e.isData3DTexture?G.setTexture3D(e,0):e.isDataArrayTexture||e.isCompressedArrayTexture?G.setTexture2DArray(e,0):G.setTexture2D(e,0),Le.unbindTexture()},this.resetState=function(){B=0,le=0,ue=null,Le.reset(),it.reset()},typeof __THREE_DEVTOOLS__<`u`&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent(`observe`,{detail:this}))}get coordinateSystem(){return te}get outputColorSpace(){return this._outputColorSpace}set outputColorSpace(e){this._outputColorSpace=e;let t=this.getContext();t.drawingBufferColorSpace=He._getDrawingBufferColorSpace(e),t.unpackColorSpace=He._getUnpackColorSpace()}},bl={name:`CopyShader`,uniforms:{tDiffuse:{value:null},opacity:{value:1}},vertexShader:`

		varying vec2 vUv;

		void main() {

			vUv = uv;
			gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

		}`,fragmentShader:`

		uniform float opacity;

		uniform sampler2D tDiffuse;

		varying vec2 vUv;

		void main() {

			vec4 texel = texture2D( tDiffuse, vUv );
			gl_FragColor = opacity * texel;


		}`},xl=class{constructor(){this.isPass=!0,this.enabled=!0,this.needsSwap=!0,this.clear=!1,this.renderToScreen=!1}setSize(){}render(){console.error(`THREE.Pass: .render() must be implemented in derived pass.`)}dispose(){}},Sl=new Pa(-1,1,1,-1,0,1),Cl=new class extends Pn{constructor(){super(),this.setAttribute(`position`,new Sn([-1,3,0,-1,-1,0,3,-1,0],3)),this.setAttribute(`uv`,new Sn([0,2,0,0,2,0],2))}},wl=class{constructor(e){this._mesh=new Y(Cl,e)}dispose(){this._mesh.geometry.dispose()}render(e){e.render(this._mesh,Sl)}get material(){return this._mesh.material}set material(e){this._mesh.material=e}},Tl=class extends xl{constructor(e,t=`tDiffuse`){super(),this.textureID=t,this.uniforms=null,this.material=null,e instanceof zi?(this.uniforms=e.uniforms,this.material=e):e&&(this.uniforms=Ii.clone(e.uniforms),this.material=new zi({name:e.name===void 0?`unspecified`:e.name,defines:Object.assign({},e.defines),uniforms:this.uniforms,vertexShader:e.vertexShader,fragmentShader:e.fragmentShader})),this._fsQuad=new wl(this.material)}render(e,t,n){this.uniforms[this.textureID]&&(this.uniforms[this.textureID].value=n.texture),this._fsQuad.material=this.material,this.renderToScreen?(e.setRenderTarget(null),this._fsQuad.render(e)):(e.setRenderTarget(t),this.clear&&e.clear(e.autoClearColor,e.autoClearDepth,e.autoClearStencil),this._fsQuad.render(e))}dispose(){this.material.dispose(),this._fsQuad.dispose()}},El=class extends xl{constructor(e,t){super(),this.scene=e,this.camera=t,this.clear=!0,this.needsSwap=!1,this.inverse=!1}render(e,t,n){let r=e.getContext(),i=e.state;i.buffers.color.setMask(!1),i.buffers.depth.setMask(!1),i.buffers.color.setLocked(!0),i.buffers.depth.setLocked(!0);let a,o;this.inverse?(a=0,o=1):(a=1,o=0),i.buffers.stencil.setTest(!0),i.buffers.stencil.setOp(r.REPLACE,r.REPLACE,r.REPLACE),i.buffers.stencil.setFunc(r.ALWAYS,a,0xffffffff),i.buffers.stencil.setClear(o),i.buffers.stencil.setLocked(!0),e.setRenderTarget(n),this.clear&&e.clear(),e.render(this.scene,this.camera),e.setRenderTarget(t),this.clear&&e.clear(),e.render(this.scene,this.camera),i.buffers.color.setLocked(!1),i.buffers.depth.setLocked(!1),i.buffers.color.setMask(!0),i.buffers.depth.setMask(!0),i.buffers.stencil.setLocked(!1),i.buffers.stencil.setFunc(r.EQUAL,1,0xffffffff),i.buffers.stencil.setOp(r.KEEP,r.KEEP,r.KEEP),i.buffers.stencil.setLocked(!0)}},Dl=class extends xl{constructor(){super(),this.needsSwap=!1}render(e){e.state.buffers.stencil.setLocked(!1),e.state.buffers.stencil.setTest(!1)}},Ol=class{constructor(e,t){if(this.renderer=e,this._pixelRatio=e.getPixelRatio(),t===void 0){let n=e.getSize(new U);this._width=n.width,this._height=n.height,t=new et(this._width*this._pixelRatio,this._height*this._pixelRatio,{type:u}),t.texture.name=`EffectComposer.rt1`}else this._width=t.width,this._height=t.height;this.renderTarget1=t,this.renderTarget2=t.clone(),this.renderTarget2.texture.name=`EffectComposer.rt2`,this.writeBuffer=this.renderTarget1,this.readBuffer=this.renderTarget2,this.renderToScreen=!0,this.passes=[],this.copyPass=new Tl(bl),this.copyPass.material.blending=0,this.timer=new Ha}swapBuffers(){let e=this.readBuffer;this.readBuffer=this.writeBuffer,this.writeBuffer=e}addPass(e){this.passes.push(e),e.setSize(this._width*this._pixelRatio,this._height*this._pixelRatio)}insertPass(e,t){this.passes.splice(t,0,e),e.setSize(this._width*this._pixelRatio,this._height*this._pixelRatio)}removePass(e){let t=this.passes.indexOf(e);t!==-1&&this.passes.splice(t,1)}isLastEnabledPass(e){for(let t=e+1;t<this.passes.length;t++)if(this.passes[t].enabled)return!1;return!0}render(e){this.timer.update(),e===void 0&&(e=this.timer.getDelta());let t=this.renderer.getRenderTarget(),n=!1;for(let t=0,r=this.passes.length;t<r;t++){let r=this.passes[t];if(r.enabled!==!1){if(r.renderToScreen=this.renderToScreen&&this.isLastEnabledPass(t),r.render(this.renderer,this.writeBuffer,this.readBuffer,e,n),r.needsSwap){if(n){let t=this.renderer.getContext(),n=this.renderer.state.buffers.stencil;n.setFunc(t.NOTEQUAL,1,0xffffffff),this.copyPass.render(this.renderer,this.writeBuffer,this.readBuffer,e),n.setFunc(t.EQUAL,1,0xffffffff)}this.swapBuffers()}El!==void 0&&(r instanceof El?n=!0:r instanceof Dl&&(n=!1))}}this.renderer.setRenderTarget(t)}reset(e){if(e===void 0){let t=this.renderer.getSize(new U);this._pixelRatio=this.renderer.getPixelRatio(),this._width=t.width,this._height=t.height,e=this.renderTarget1.clone(),e.setSize(this._width*this._pixelRatio,this._height*this._pixelRatio)}this.renderTarget1.dispose(),this.renderTarget2.dispose(),this.renderTarget1=e,this.renderTarget2=e.clone(),this.writeBuffer=this.renderTarget1,this.readBuffer=this.renderTarget2}setSize(e,t){this._width=e,this._height=t;let n=this._width*this._pixelRatio,r=this._height*this._pixelRatio;this.renderTarget1.setSize(n,r),this.renderTarget2.setSize(n,r);for(let e=0;e<this.passes.length;e++)this.passes[e].setSize(n,r)}setPixelRatio(e){this._pixelRatio=e,this.setSize(this._width,this._height)}dispose(){this.renderTarget1.dispose(),this.renderTarget2.dispose(),this.copyPass.dispose()}},kl=class extends xl{constructor(e,t,n=null,r=null,i=null){super(),this.scene=e,this.camera=t,this.overrideMaterial=n,this.clearColor=r,this.clearAlpha=i,this.clear=!0,this.clearDepth=!1,this.needsSwap=!1,this.isRenderPass=!0,this._oldClearColor=new q}render(e,t,n){let r=e.autoClear;e.autoClear=!1;let i,a;this.overrideMaterial!==null&&(a=this.scene.overrideMaterial,this.scene.overrideMaterial=this.overrideMaterial),this.clearColor!==null&&(e.getClearColor(this._oldClearColor),e.setClearColor(this.clearColor,e.getClearAlpha())),this.clearAlpha!==null&&(i=e.getClearAlpha(),e.setClearAlpha(this.clearAlpha)),this.clearDepth==1&&e.clearDepth(),e.setRenderTarget(this.renderToScreen?null:n),this.clear===!0&&e.clear(e.autoClearColor,e.autoClearDepth,e.autoClearStencil),e.render(this.scene,this.camera),this.clearColor!==null&&e.setClearColor(this._oldClearColor),this.clearAlpha!==null&&e.setClearAlpha(i),this.overrideMaterial!==null&&(this.scene.overrideMaterial=a),e.autoClear=r}},Al={name:`LuminosityHighPassShader`,uniforms:{tDiffuse:{value:null},luminosityThreshold:{value:1},smoothWidth:{value:1},defaultColor:{value:new q(0)},defaultOpacity:{value:0}},vertexShader:`

		varying vec2 vUv;

		void main() {

			vUv = uv;

			gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

		}`,fragmentShader:`

		uniform sampler2D tDiffuse;
		uniform vec3 defaultColor;
		uniform float defaultOpacity;
		uniform float luminosityThreshold;
		uniform float smoothWidth;

		varying vec2 vUv;

		void main() {

			vec4 texel = texture2D( tDiffuse, vUv );

			float v = luminance( texel.xyz );

			vec4 outputColor = vec4( defaultColor.rgb, defaultOpacity );

			float alpha = smoothstep( luminosityThreshold, luminosityThreshold + smoothWidth, v );

			gl_FragColor = mix( outputColor, texel, alpha );

		}`},jl=class e extends xl{constructor(e,t=1,n,r){super(),this.strength=t,this.radius=n,this.threshold=r,this.resolution=e===void 0?new U(256,256):new U(e.x,e.y),this.clearColor=new q(0,0,0),this.needsSwap=!1,this.renderTargetsHorizontal=[],this.renderTargetsVertical=[],this.nMips=5;let i=Math.round(this.resolution.x/2),a=Math.round(this.resolution.y/2);this.renderTargetBright=new et(i,a,{type:u,depthBuffer:!1}),this.renderTargetBright.texture.name=`UnrealBloomPass.bright`,this.renderTargetBright.texture.generateMipmaps=!1;for(let e=0;e<this.nMips;e++){let t=new et(i,a,{type:u,depthBuffer:!1});t.texture.name=`UnrealBloomPass.h`+e,t.texture.generateMipmaps=!1,this.renderTargetsHorizontal.push(t);let n=new et(i,a,{type:u,depthBuffer:!1});n.texture.name=`UnrealBloomPass.v`+e,n.texture.generateMipmaps=!1,this.renderTargetsVertical.push(n),i=Math.round(i/2),a=Math.round(a/2)}let o=Al;this.highPassUniforms=Ii.clone(o.uniforms),this.highPassUniforms.luminosityThreshold.value=r,this.highPassUniforms.smoothWidth.value=.01,this.materialHighPassFilter=new zi({uniforms:this.highPassUniforms,vertexShader:o.vertexShader,fragmentShader:o.fragmentShader}),this.separableBlurMaterials=[];let s=[6,10,14,18,22];i=Math.round(this.resolution.x/2),a=Math.round(this.resolution.y/2);for(let e=0;e<this.nMips;e++)this.separableBlurMaterials.push(this._getSeparableBlurMaterial(s[e])),this.separableBlurMaterials[e].uniforms.invSize.value=new U(1/i,1/a),i=Math.round(i/2),a=Math.round(a/2);this.compositeMaterial=this._getCompositeMaterial(this.nMips),this.compositeMaterial.uniforms.blurTexture1.value=this.renderTargetsVertical[0].texture,this.compositeMaterial.uniforms.blurTexture2.value=this.renderTargetsVertical[1].texture,this.compositeMaterial.uniforms.blurTexture3.value=this.renderTargetsVertical[2].texture,this.compositeMaterial.uniforms.blurTexture4.value=this.renderTargetsVertical[3].texture,this.compositeMaterial.uniforms.blurTexture5.value=this.renderTargetsVertical[4].texture,this.compositeMaterial.uniforms.bloomStrength.value=t,this.compositeMaterial.uniforms.bloomRadius.value=.1;let c=[1,.8,.6,.4,.2];this.compositeMaterial.uniforms.bloomFactors.value=c,this.bloomTintColors=[new W(1,1,1),new W(1,1,1),new W(1,1,1),new W(1,1,1),new W(1,1,1)],this.compositeMaterial.uniforms.bloomTintColors.value=this.bloomTintColors,this.copyUniforms=Ii.clone(bl.uniforms),this.blendMaterial=new zi({uniforms:this.copyUniforms,vertexShader:bl.vertexShader,fragmentShader:bl.fragmentShader,premultipliedAlpha:!0,blending:2,depthTest:!1,depthWrite:!1,transparent:!0}),this._oldClearColor=new q,this._oldClearAlpha=1,this._basic=new fr,this._fsQuad=new wl(null)}dispose(){for(let e=0;e<this.renderTargetsHorizontal.length;e++)this.renderTargetsHorizontal[e].dispose();for(let e=0;e<this.renderTargetsVertical.length;e++)this.renderTargetsVertical[e].dispose();this.renderTargetBright.dispose();for(let e=0;e<this.separableBlurMaterials.length;e++)this.separableBlurMaterials[e].dispose();this.compositeMaterial.dispose(),this.blendMaterial.dispose(),this._basic.dispose(),this._fsQuad.dispose()}setSize(e,t){let n=Math.round(e/2),r=Math.round(t/2);this.renderTargetBright.setSize(n,r);for(let e=0;e<this.nMips;e++)this.renderTargetsHorizontal[e].setSize(n,r),this.renderTargetsVertical[e].setSize(n,r),this.separableBlurMaterials[e].uniforms.invSize.value=new U(1/n,1/r),n=Math.round(n/2),r=Math.round(r/2)}render(t,n,r,i,a){t.getClearColor(this._oldClearColor),this._oldClearAlpha=t.getClearAlpha();let o=t.autoClear;t.autoClear=!1,t.setClearColor(this.clearColor,0),a&&t.state.buffers.stencil.setTest(!1),this.renderToScreen&&(this._fsQuad.material=this._basic,this._basic.map=r.texture,t.setRenderTarget(null),t.clear(),this._fsQuad.render(t)),this.highPassUniforms.tDiffuse.value=r.texture,this.highPassUniforms.luminosityThreshold.value=this.threshold,this._fsQuad.material=this.materialHighPassFilter,t.setRenderTarget(this.renderTargetBright),t.clear(),this._fsQuad.render(t);let s=this.renderTargetBright;for(let n=0;n<this.nMips;n++)this._fsQuad.material=this.separableBlurMaterials[n],this.separableBlurMaterials[n].uniforms.colorTexture.value=s.texture,this.separableBlurMaterials[n].uniforms.direction.value=e.BlurDirectionX,t.setRenderTarget(this.renderTargetsHorizontal[n]),t.clear(),this._fsQuad.render(t),this.separableBlurMaterials[n].uniforms.colorTexture.value=this.renderTargetsHorizontal[n].texture,this.separableBlurMaterials[n].uniforms.direction.value=e.BlurDirectionY,t.setRenderTarget(this.renderTargetsVertical[n]),t.clear(),this._fsQuad.render(t),s=this.renderTargetsVertical[n];this._fsQuad.material=this.compositeMaterial,this.compositeMaterial.uniforms.bloomStrength.value=this.strength,this.compositeMaterial.uniforms.bloomRadius.value=this.radius,this.compositeMaterial.uniforms.bloomTintColors.value=this.bloomTintColors,t.setRenderTarget(this.renderTargetsHorizontal[0]),t.clear(),this._fsQuad.render(t),this._fsQuad.material=this.blendMaterial,this.copyUniforms.tDiffuse.value=this.renderTargetsHorizontal[0].texture,a&&t.state.buffers.stencil.setTest(!0),this.renderToScreen?(t.setRenderTarget(null),this._fsQuad.render(t)):(t.setRenderTarget(r),this._fsQuad.render(t)),t.setClearColor(this._oldClearColor,this._oldClearAlpha),t.autoClear=o}_getSeparableBlurMaterial(e){let t=[],n=e/3;for(let r=0;r<e;r++)t.push(.39894*Math.exp(-.5*r*r/(n*n))/n);let r=[],i=[];for(let n=1;n<e;n+=2){let a=t[n],o=n+1<e?t[n+1]:0,s=a+o;r.push((n*a+(n+1)*o)/s),i.push(s)}return new zi({defines:{KERNEL_PAIRS:r.length},uniforms:{colorTexture:{value:null},invSize:{value:new U(.5,.5)},direction:{value:new U(.5,.5)},centerWeight:{value:t[0]},gaussianOffsets:{value:r},gaussianWeights:{value:i}},vertexShader:`

				varying vec2 vUv;

				void main() {

					vUv = uv;
					gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

				}`,fragmentShader:`

				#include <common>

				varying vec2 vUv;

				uniform sampler2D colorTexture;
				uniform vec2 invSize;
				uniform vec2 direction;
				uniform float centerWeight;
				uniform float gaussianOffsets[KERNEL_PAIRS];
				uniform float gaussianWeights[KERNEL_PAIRS];

				void main() {

					vec3 diffuseSum = texture2D( colorTexture, vUv ).rgb * centerWeight;

					for ( int i = 0; i < KERNEL_PAIRS; i ++ ) {

						vec2 uvOffset = direction * invSize * gaussianOffsets[ i ];
						vec3 sample1 = texture2D( colorTexture, vUv + uvOffset ).rgb;
						vec3 sample2 = texture2D( colorTexture, vUv - uvOffset ).rgb;
						diffuseSum += ( sample1 + sample2 ) * gaussianWeights[ i ];

					}

					gl_FragColor = vec4( diffuseSum, 1.0 );

				}`})}_getCompositeMaterial(e){return new zi({defines:{NUM_MIPS:e},uniforms:{blurTexture1:{value:null},blurTexture2:{value:null},blurTexture3:{value:null},blurTexture4:{value:null},blurTexture5:{value:null},bloomStrength:{value:1},bloomFactors:{value:null},bloomTintColors:{value:null},bloomRadius:{value:0}},vertexShader:`

				varying vec2 vUv;

				void main() {

					vUv = uv;
					gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

				}`,fragmentShader:`

				varying vec2 vUv;

				uniform sampler2D blurTexture1;
				uniform sampler2D blurTexture2;
				uniform sampler2D blurTexture3;
				uniform sampler2D blurTexture4;
				uniform sampler2D blurTexture5;
				uniform float bloomStrength;
				uniform float bloomRadius;
				uniform float bloomFactors[NUM_MIPS];
				uniform vec3 bloomTintColors[NUM_MIPS];

				float lerpBloomFactor( const in float factor ) {

					float mirrorFactor = 1.2 - factor;
					return mix( factor, mirrorFactor, bloomRadius );

				}

				void main() {

					// 3.0 for backwards compatibility with previous alpha-based intensity
					vec3 bloom = 3.0 * bloomStrength * (
						lerpBloomFactor( bloomFactors[ 0 ] ) * bloomTintColors[ 0 ] * texture2D( blurTexture1, vUv ).rgb +
						lerpBloomFactor( bloomFactors[ 1 ] ) * bloomTintColors[ 1 ] * texture2D( blurTexture2, vUv ).rgb +
						lerpBloomFactor( bloomFactors[ 2 ] ) * bloomTintColors[ 2 ] * texture2D( blurTexture3, vUv ).rgb +
						lerpBloomFactor( bloomFactors[ 3 ] ) * bloomTintColors[ 3 ] * texture2D( blurTexture4, vUv ).rgb +
						lerpBloomFactor( bloomFactors[ 4 ] ) * bloomTintColors[ 4 ] * texture2D( blurTexture5, vUv ).rgb
					);

					float bloomAlpha = max( bloom.r, max( bloom.g, bloom.b ) );
					gl_FragColor = vec4( bloom, bloomAlpha );

				}`})}};jl.BlurDirectionX=new U(1,0),jl.BlurDirectionY=new U(0,1);var Ml={name:`OutputShader`,uniforms:{tDiffuse:{value:null},toneMappingExposure:{value:1}},vertexShader:`
		precision highp float;

		uniform mat4 modelViewMatrix;
		uniform mat4 projectionMatrix;

		attribute vec3 position;
		attribute vec2 uv;

		varying vec2 vUv;

		void main() {

			vUv = uv;
			gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

		}`,fragmentShader:`

		precision highp float;

		uniform sampler2D tDiffuse;

		#include <tonemapping_pars_fragment>
		#include <colorspace_pars_fragment>

		varying vec2 vUv;

		void main() {

			gl_FragColor = texture2D( tDiffuse, vUv );

			// tone mapping

			#ifdef LINEAR_TONE_MAPPING

				gl_FragColor.rgb = LinearToneMapping( gl_FragColor.rgb );

			#elif defined( REINHARD_TONE_MAPPING )

				gl_FragColor.rgb = ReinhardToneMapping( gl_FragColor.rgb );

			#elif defined( CINEON_TONE_MAPPING )

				gl_FragColor.rgb = CineonToneMapping( gl_FragColor.rgb );

			#elif defined( ACES_FILMIC_TONE_MAPPING )

				gl_FragColor.rgb = ACESFilmicToneMapping( gl_FragColor.rgb );

			#elif defined( AGX_TONE_MAPPING )

				gl_FragColor.rgb = AgXToneMapping( gl_FragColor.rgb );

			#elif defined( NEUTRAL_TONE_MAPPING )

				gl_FragColor.rgb = NeutralToneMapping( gl_FragColor.rgb );

			#elif defined( CUSTOM_TONE_MAPPING )

				gl_FragColor.rgb = CustomToneMapping( gl_FragColor.rgb );

			#endif

			// color space

			#ifdef SRGB_TRANSFER

				gl_FragColor = sRGBTransferOETF( gl_FragColor );

			#endif

		}`},Nl=class extends xl{constructor(){super(),this.isOutputPass=!0,this.uniforms=Ii.clone(Ml.uniforms),this.material=new Bi({name:Ml.name,uniforms:this.uniforms,vertexShader:Ml.vertexShader,fragmentShader:Ml.fragmentShader}),this._fsQuad=new wl(this.material),this._outputColorSpace=null,this._toneMapping=null}render(e,t,n){this.uniforms.tDiffuse.value=n.texture,this.uniforms.toneMappingExposure.value=e.toneMappingExposure,(this._outputColorSpace!==e.outputColorSpace||this._toneMapping!==e.toneMapping)&&(this._outputColorSpace=e.outputColorSpace,this._toneMapping=e.toneMapping,this.material.defines={},He.getTransfer(this._outputColorSpace)===`srgb`&&(this.material.defines.SRGB_TRANSFER=``),this._toneMapping===1?this.material.defines.LINEAR_TONE_MAPPING=``:this._toneMapping===2?this.material.defines.REINHARD_TONE_MAPPING=``:this._toneMapping===3?this.material.defines.CINEON_TONE_MAPPING=``:this._toneMapping===4?this.material.defines.ACES_FILMIC_TONE_MAPPING=``:this._toneMapping===6?this.material.defines.AGX_TONE_MAPPING=``:this._toneMapping===7?this.material.defines.NEUTRAL_TONE_MAPPING=``:this._toneMapping===5&&(this.material.defines.CUSTOM_TONE_MAPPING=``),this.material.needsUpdate=!0),this.renderToScreen===!0?(e.setRenderTarget(null),this._fsQuad.render(e)):(e.setRenderTarget(t),this.clear&&e.clear(e.autoClearColor,e.autoClearDepth,e.autoClearStencil),this._fsQuad.render(e))}dispose(){this.material.dispose(),this._fsQuad.dispose()}},Pl={aizomeAbyss:`#020711`,deepIndigo:`#07182F`,rainIndigo:`#0D2748`,hanadaBlue:`#345F91`,moonlitSlate:`#7991AE`,gofunIvory:`#E5DFD0`,kinpakuGold:`#D5B45F`,paleGoldCore:`#F0D58D`,shuVermilion:`#C74735`,lanternAmber:`#D9873F`,rokushoGreen:`#3D8873`,seijiCyan:`#5799A0`,fujiViolet:`#735F8D`,tempIzakaya:`#F09A48`,tempSoba:`#F4AB5A`,tempBookshop:`#F5C47C`,tempKissaten:`#F4BF74`,tempTea:`#F7D19A`,tempPharmacy:`#DCEAE6`,tempTrain:`#F2D9AA`,tempMoon:`#6F96C8`},Fl=[`#D5B45F`,`#5C92CE`,`#D26552`,`#5FAAB2`,`#4CA086`,`#947FB8`,`#E09950`,`#D6D1C4`];function Il(e,{signal:t}){let n=1,r=0,i=e=>{r=e.touches.length};for(let n of[`touchstart`,`touchend`,`touchcancel`])e.addEventListener(n,i,{capture:!0,passive:!0,signal:t});let a=e=>{e.preventDefault(),e.stopImmediatePropagation()};e.addEventListener(`gesturestart`,e=>{a(e),n=1},{capture:!0,passive:!1,signal:t}),e.addEventListener(`gestureend`,a,{capture:!0,passive:!1,signal:t}),e.addEventListener(`gesturechange`,e=>{if(a(e),r>0||!(e.scale>0))return;let t=e.scale/n;n=e.scale,t!==1&&e.target.dispatchEvent(new WheelEvent(`wheel`,{deltaY:-100*Math.log(t),deltaMode:0,ctrlKey:!0,clientX:e.clientX,clientY:e.clientY,bubbles:!0,cancelable:!0,composed:!0}))},{capture:!0,passive:!1,signal:t})}function Ll(e,t,n=1){let r=Math.sin(e*127.1+t*311.7+n*74.7)*43758.5453123;return r-Math.floor(r)}function Rl(e,t,n,r,i){let a=new Uint32Array(e),o=new Float64Array(e);for(let s=0;s<e;s++){let c=((s/e*n+r)*t%t+t)%t,l=Math.floor(c),u=c-l;a[s]=l*i,o[s]=u*u*(3-2*u)}return{offset:a,mix:o}}function zl(e,t,n,r,{uScale:i=1,vScale:a=1,uBias:o=0,vBias:s=0}={}){let c=t+1,l=new Float64Array(c*(n+1));for(let e=0;e<n;e++){let n=e*c;for(let i=0;i<t;i++)l[n+i]=Ll(i,e,r);l[n+t]=l[n]}l.copyWithin(n*c,0,c);let u=Rl(e,t,i,o,1),d=Rl(e,n,a,s,c);return(e,t)=>{let n=u.offset[e]+d.offset[t],r=u.mix[e],i=d.mix[t],a=l[n],o=l[n+1],s=l[n+c],f=l[n+c+1];return(a*(1-r)+o*r)*(1-i)+(s*(1-r)+f*r)*i}}function Bl(e,t,n,r,i,a){let o=[];for(let s=0;s<i;s++)o.push(zl(e,t,n,r+s*19,a)),t*=2,n*=2;return(e,t)=>{let n=0,r=.5;for(let i=0;i<o.length;i++)n+=r*o[i](e,t),r*=.5;return n}}function Vl(e,t,n){return Float64Array.from({length:e*t},(t,r)=>Ll(r%e,Math.floor(r/e),n))}function Hl(e){return e<0?0:e>1?1:e}function Ul(t,n,r,o=2.6){let s=new Uint8Array(n*r*4);for(let e=0;e<r;e++){let i=e*n,a=e===0?(r-1)*n:i-n,c=e+1===r?0:i+n;for(let r=0;r<n;r++){let l=r===0?n-1:r-1,u=r+1===n?0:r+1,d=t[a+l],f=t[a+r],p=t[a+u],m=t[i+l],h=t[i+u],g=t[c+l],_=t[c+r],v=t[c+u],y=p+2*h+v-(d+2*m+g),b=g+2*_+v-(d+2*f+p),x=-y*o,S=b*o,C=1,w=1/Math.hypot(x,S,C);x*=w,S*=w,C*=w;let T=(e*n+r)*4;s[T+0]=Math.round((x*.5+.5)*255),s[T+1]=Math.round((S*.5+.5)*255),s[T+2]=Math.round((C*.5+.5)*255),s[T+3]=255}}let c=new Tr(s,n,r,m);return c.colorSpace=``,c.wrapS=c.wrapT=e,c.generateMipmaps=!0,c.minFilter=a,c.magFilter=i,c.anisotropy=4,c.needsUpdate=!0,c}function Wl(t,n,r){let o=new Uint8Array(n*r*4);for(let e=0;e<n*r;e++){let n=Math.round(Hl(t[e])*255),r=e*4;o[r+0]=n,o[r+1]=n,o[r+2]=n,o[r+3]=255}let s=new Tr(o,n,r,m);return s.colorSpace=``,s.wrapS=s.wrapT=e,s.generateMipmaps=!0,s.minFilter=a,s.magFilter=i,s.anisotropy=4,s.needsUpdate=!0,s}function Gl(t,n,r){let o=new Uint8Array(n*r*4);for(let e=0;e<n*r;e++)o[e*4+0]=Math.round(Hl(t[e*3+0]/255)*255),o[e*4+1]=Math.round(Hl(t[e*3+1]/255)*255),o[e*4+2]=Math.round(Hl(t[e*3+2]/255)*255),o[e*4+3]=255;let s=new Tr(o,n,r,m);return s.colorSpace=k,s.wrapS=s.wrapT=e,s.generateMipmaps=!0,s.minFilter=a,s.magFilter=i,s.anisotropy=4,s.needsUpdate=!0,s}function Kl(e,t=512,n=1){let r=t,i=t,a=new Float32Array(r*i*3),o=new Float32Array(r*i),s=new Float32Array(r*i),c=new Float32Array(r*i),l=2.8;if(e===`yakisugiCedar`||e===`naturalCedar`){let t=e===`yakisugiCedar`,u=t?[52,43,39]:[118,86,58],d=t?[78,63,55]:[152,114,78];l=t?3.2:2.4;let f=Array.from({length:8},(e,t)=>{let i=Ll(t,3,n);return{pVar:i,sample:Bl(r,16,4,n+t*5,4,{uScale:2,vScale:.35,uBias:i*.7,vBias:i*3.1})}}),p=zl(r,64,16,n+41),m=t?zl(r,32,64,n+77):null,h=zl(r,8,4,n+99),g=zl(r,24,4,n+13,{vScale:.25});for(let e=0;e<i;e++){let n=e/i;for(let i=0;i<r;i++){let l=i/r,_=Math.floor(l*8),v=l*8-_,{pVar:y,sample:b}=f[_],x=v<.045||v>.955?0:1,S=Math.min(1,Math.min(v,1-v)/.09),C=b(i,e),w=p(i,e),T=t?m(i,e)*.25:0,E=Hl((n-.66)/.34)*(.65+.35*h(i,e)),D=g(i,e)*.14,O=x*(.28+.42*S+.22*C+.08*w-T*.35),k=(.76+.24*y)*(.78+.34*C)*(.35+.65*S)*(1-E*.28-D),A=Hl(C*.8+y*.2),j=e*r+i;a[j*3+0]=(u[0]*(1-A)+d[0]*A)*k,a[j*3+1]=(u[1]*(1-A)+d[1]*A)*k,a[j*3+2]=(u[2]*(1-A)+d[2]*A)*k,o[j]=O,s[j]=Hl((t?.74:.7)-C*.12-E*.24+(1-S)*.15),c[j]=Hl(.32+.68*S*(.85+.15*C))}}}else if(e===`shikkuiPlaster`){let e=[132,128,120];l=1.9;let t=Bl(r,6,6,n,4),u=zl(r,48,48,n+23),d=Bl(r,12,4,n+55,3,{vScale:.3}),f=Bl(r,8,8,n+89,3,{uScale:1.4,vScale:1.4});for(let n=0;n<i;n++){let l=n/i;for(let i=0;i<r;i++){let p=t(i,n),m=u(i,n),h=d(i,n),g=Hl(1-l*4.5)*.18,_=Math.abs(f(i,n)-.5),v=_<.012?(1-_/.012)*.35:0,y=n*r+i,b=.82+.22*p-h*.16-g-v*.45;a[y*3+0]=e[0]*b*(.98+.04*m),a[y*3+1]=e[1]*b*(.98+.04*m),a[y*3+2]=(e[2]+6*h)*b,o[y]=Hl(.5+(p-.5)*.45+(m-.5)*.16-v),s[y]=Hl(.84+(m-.5)*.1-h*.06),c[y]=Hl(.88-v*.55-g*.65)}}}else if(e===`darkCeramicTile`||e===`pharmacyTile`){let t=e===`pharmacyTile`,u=t?12:10,d=t?[136,146,144]:[36,68,58],f=t?[64,70,70]:[20,26,26];l=3;let p=Vl(u,16,n),m=Bl(r,8,8,n+17,3);for(let e=0;e<i;e++){let n=e/i,l=Math.floor(n*16),h=n*16-l;for(let n=0;n<r;n++){let i=(n/r*u+l%2*.5)%u,g=Math.floor(i),_=i-g,v=_<.06||_>.94||h<.08||h>.92,y=Math.min(1,Math.min(Math.min(_,1-_)/.12,Math.min(h,1-h)/.15)),b=p[l*u+g],x=m(n,e),S=e*r+n;if(v)a[S*3+0]=f[0],a[S*3+1]=f[1],a[S*3+2]=f[2],o[S]=.12,s[S]=.92,c[S]=.42;else{let e=(.86+.22*b)*(.9+.12*x);a[S*3+0]=d[0]*e,a[S*3+1]=d[1]*e,a[S*3+2]=d[2]*e,o[S]=.45+.48*y+(x-.5)*.08,s[S]=Hl((t?.34:.28)+(1-y)*.18+b*.1),c[S]=Hl(.68+.32*y)}}}}else if(e===`kawaraTile`){l=4.2;let e=Vl(10,8,n),t=Bl(r,10,10,n+31,3);for(let n=0;n<i;n++){let l=n/i,u=Math.floor(l*8),d=l*8-u;for(let i=0;i<r;i++){let l=i/r,f=Math.floor(l*10),p=l*10-f,m=.5+.5*Math.cos(p*Math.PI*2),h=d<.14?d/.14:1,g=e[u*10+f],_=t(i,n),v=n*r+i,y=66+g*22+m*18+_*10,b=.45+.55*h;a[v*3+0]=y*.94*b,a[v*3+1]=y*.98*b,a[v*3+2]=y*1.12*b,o[v]=Hl(.18+m*.52+d*.24)*(.4+.6*h),s[v]=Hl(.46+(1-m)*.18+(1-_)*.1),c[v]=Hl(.38+.62*h*(.72+.28*m))}}}else if(e===`wetGranite`||e===`weatheredConcrete`){let t=e===`weatheredConcrete`,u=t?[88,94,104]:[80,86,94];l=t?2.4:3.2;let d=Bl(r,6,6,n,4),f=zl(r,48,48,n+19),p=t?zl(r,20,4,n+61,{vScale:.2}):null;for(let e=0;e<i;e++){let n=e/i;for(let i=0;i<r;i++){let l=d(i,e),m=f(i,e),h=t&&Math.abs(n*4%1)<.025?.55:1,g=t?p(i,e)*.22:0,_=t?Hl((n-.6)*1.4)*.25:.45*l,v=e*r+i,y=(.74+.34*l+(m-.5)*.16-g)*h*(1-_*.25);a[v*3+0]=u[0]*y,a[v*3+1]=u[1]*y,a[v*3+2]=(u[2]+6)*y,o[v]=Hl((.45+.35*l+.2*m)*h),s[v]=Hl((t?.84:.56)-_*.26+(m-.5)*.14),c[v]=Hl((.72+.28*l)*h)}}}else if(e===`shutterSteel`){l=3.8;let e=Bl(r,8,8,n+41,3);for(let t=0;t<i;t++){let n=t/i,l=Math.floor(n*28),u=n*28-l,d=Math.sin(u*Math.PI);for(let i=0;i<r;i++){let l=e(i,t),u=Hl((n-.55)*1.6)*.22,f=t*r+i,p=(58+d*24)*(.84+.22*l-u);a[f*3+0]=p*.94,a[f*3+1]=+p,a[f*3+2]=p*1.1,o[f]=.22+.72*d,s[f]=Hl(.48+l*.24+u*.18),c[f]=Hl(.45+.55*d)}}}else{let t=e===`agedBrass`,u=t?[168,134,74]:[58,66,78];l=1.6;let d=Bl(r,8,8,n+7,3),f=zl(r,32,6,n+29,{vScale:.25});for(let e=0;e<i;e++)for(let n=0;n<r;n++){let i=d(n,e),l=f(n,e),p=e*r+n,m=.8+.24*i+(l-.5)*.1;a[p*3+0]=u[0]*m,a[p*3+1]=u[1]*m,a[p*3+2]=u[2]*m,o[p]=.4+.35*i+.25*l,s[p]=Hl((t?.36:.52)+(1-i)*.18),c[p]=.84+.16*i}}return{map:Gl(a,r,i),normalMap:Ul(o,r,i,l),roughnessMap:Wl(s,r,i),aoMap:Wl(c,r,i)}}function ql(e=256){let t=e,n=e,r=new Float32Array(t*n),i=new Float32Array(t*n),a=zl(t,36,4,17,{vScale:.18}),o=zl(t,48,28,33);for(let e=0;e<n;e++)for(let n=0;n<t;n++){let s=a(n,e),c=o(n,e)**4,l=e*t+n;r[l]=Hl(.45+s*.22+c*.33),i[l]=Hl(.08+(1-s)*.16+c*.08)}return{normalMap:Ul(r,t,n,1.5),roughnessMap:Wl(i,t,n)}}function Jl(e){let t=document.createElement(`canvas`);t.width=512,t.height=256;let n=t.getContext(`2d`),r=n.createLinearGradient(0,0,0,256);r.addColorStop(0,`#0a1d3a`),r.addColorStop(.28,`#1b3b66`),r.addColorStop(.46,`#385d8a`),r.addColorStop(.54,`#6d4726`),r.addColorStop(.72,`#2a1d18`),r.addColorStop(1,`#0a0d14`),n.fillStyle=r,n.fillRect(0,0,512,256);for(let[e,t,r,i]of[[.14,.51,46,`rgba(245,176,92,0.58)`],[.36,.5,38,`rgba(232,148,74,0.52)`],[.62,.52,44,`rgba(244,188,108,0.55)`],[.84,.5,34,`rgba(130,192,208,0.40)`],[.5,.18,70,`rgba(128,168,225,0.42)`]]){let a=n.createRadialGradient(e*512,t*256,2,e*512,t*256,r);a.addColorStop(0,i),a.addColorStop(1,`rgba(0,0,0,0)`),n.fillStyle=a,n.fillRect(0,0,512,256)}let i=new ci(t);i.mapping=303,i.colorSpace=k;let a=new Ao(e);a.compileEquirectangularShader();let o=a.fromEquirectangular(i);return i.dispose(),a.dispose(),o}var Yl=new _a,Xl=`/assets/kyoto`;function Zl(e){Xl=String(e||`/assets/kyoto`).replace(/\/+$/,``)}function Ql(t,{repeatX:n=1,repeatY:r=1,srgb:o=!0,wrap:s=e,trackTex:c=null,onLoad:l=null}={}){let u=Yl.load(`${Xl}/${t}`,e=>{e.needsUpdate=!0,l&&l(e)});return u.colorSpace=o?k:``,u.wrapS=u.wrapT=s,u.repeat.set(n,r),u.anisotropy=8,u.generateMipmaps=!0,u.minFilter=a,u.magFilter=i,c&&c(u),u}function $l(e,t,{repeatX:n=1,repeatY:r=1,normStrength:i=2.6,roughBase:a=.72,roughRange:o=.24,invertHeight:s=!1,trackTex:c=null}={}){return Ql(t,{repeatX:n,repeatY:r,srgb:!0,trackTex:c,onLoad(t){let l=t.image;if(!l||!l.width||!l.height)return;let u=document.createElement(`canvas`);u.width=512,u.height=512;let d=u.getContext(`2d`,{willReadFrequently:!0});d.drawImage(l,0,0,512,512);let f=d.getImageData(0,0,512,512).data,p=new Float32Array(262144),m=new Float32Array(262144),h=new Float32Array(262144);for(let e=0;e<262144;e++){let t=f[e*4+0]/255,n=f[e*4+1]/255,r=f[e*4+2]/255,i=.299*t+.587*n+.114*r,c=s?1-i:i;p[e]=c,m[e]=Hl(a+(.5-c)*o),h[e]=Hl(.45+c*.55)}let g=Ul(p,512,512,i),_=Wl(m,512,512),v=Wl(h,512,512);for(let e of[g,_,v])e.repeat.set(n,r),e.anisotropy=8,c&&c(e);e.map=t,e.normalMap=g,e.roughnessMap=_,e.aoMap=v,e.needsUpdate=!0}})}function eu(t,n,{repeatX:r=1,repeatY:o=1,offsetX:s=0,offsetY:c=0,emissiveBoost:l=1,trackTex:u=null}={}){Ql(n,{repeatX:r,repeatY:o,srgb:!0,trackTex:u,onLoad(n){let d=n.image;if(!d||!d.width||!d.height)return;let f=document.createElement(`canvas`);f.width=512,f.height=512;let p=f.getContext(`2d`,{willReadFrequently:!0});p.drawImage(d,0,0,512,512);let h=p.getImageData(0,0,512,512).data,g=new Uint8Array(1048576),_=new Float32Array(262144),v=new Float32Array(262144);for(let e=0;e<262144;e++){let t=h[e*4+0]/255,n=h[e*4+1]/255,r=h[e*4+2]/255,i=.299*t+.587*n+.114*r;_[e]=i;let a=Math.max(0,t-r*1.12),o=Hl((t-.3)*2.6)*Hl(a*3.8),s=o*l;g[e*4+0]=Math.round(Hl(t*s)*255),g[e*4+1]=Math.round(Hl(n*s*.92)*255),g[e*4+2]=Math.round(Hl(r*s*.78)*255),g[e*4+3]=255,v[e]=Hl(.84-o*.54-i*.12)}let y=new Tr(g,512,512,m);y.colorSpace=k,y.wrapS=y.wrapT=e,y.generateMipmaps=!0,y.minFilter=a,y.magFilter=i,y.anisotropy=8,y.needsUpdate=!0;let b=Ul(_,512,512,2.4),x=Wl(v,512,512);for(let e of[n,y,b,x])e.repeat.set(r,o),e.offset.set(s,c),e!==n&&u&&u(e);t.map=n,t.emissiveMap=y,t.normalMap=b,t.normalScale=new U(.95,.95),t.roughnessMap=x,t.needsUpdate=!0}})}function tu(e,t,n=new W){let r=e.x*.07+e.z*.05,i=1.65+(Math.abs(r)-Math.floor(Math.abs(r)))*1.25,a=((e.y-30+t*i)%124+124)%124;return n.set(e.x+Math.sin(t*.26+r+a*.038)*2.2,30+a,e.z+Math.cos(t*.22+r+a*.028)*1.8),n}function nu(){return new zi({side:1,depthWrite:!1,uniforms:{uTime:{value:0},uNebulaStrength:{value:.78},uCityGlow:{value:1},uSkyReveal:{value:.35},uWideSkyBlend:{value:0}},vertexShader:`
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,fragmentShader:`
      uniform float uTime;
      uniform float uNebulaStrength;
      uniform float uCityGlow;
      uniform float uSkyReveal;
      uniform float uWideSkyBlend;
      varying vec3 vDir;

      float hash3(vec3 p) {
        p = fract(p * 0.3183099 + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }
      float noise3(vec3 x) {
        vec3 i = floor(x);
        vec3 f = fract(x);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(mix(hash3(i+vec3(0,0,0)), hash3(i+vec3(1,0,0)), f.x),
              mix(hash3(i+vec3(0,1,0)), hash3(i+vec3(1,1,0)), f.x), f.y),
          mix(mix(hash3(i+vec3(0,0,1)), hash3(i+vec3(1,0,1)), f.x),
              mix(hash3(i+vec3(0,1,1)), hash3(i+vec3(1,1,1)), f.x), f.y),
          f.z
        );
      }
      float fbm(vec3 p) {
        float v = 0.0;
        float a = 0.50;
        for (int i = 0; i < 4; i++) {
          v += a * noise3(p);
          p = p * 2.04 + vec3(7.3, 4.9, 2.7);
          a *= 0.48;
        }
        return v;
      }

      void main() {
        vec3 d = normalize(vDir);
        float elev = clamp(d.y, -1.0, 1.0);

        // Calibrated linear-space Aizome-Indigo celestial gradient (#020711 -> #07182F -> #0D2748)
        vec3 aizomeAbyss = vec3(0.0022, 0.0052, 0.0145);
        vec3 deepIndigo  = vec3(0.0065, 0.0175, 0.0440);
        vec3 rainIndigo  = vec3(0.0145, 0.0360, 0.0780);
        vec3 hanadaMist  = vec3(0.0260, 0.0560, 0.1060);

        vec3 col = mix(aizomeAbyss, rainIndigo, smoothstep(-0.24, 0.03, elev));
        col = mix(col, deepIndigo, smoothstep(0.04, 0.36, elev));
        col = mix(col, aizomeAbyss * 1.15, smoothstep(0.42, 0.92, elev));

        // 1. Low- & mid-frequency domain-warped sumi-e ink-wash cloud sweeps
        vec3 pBase = d * 2.3 + vec3(uTime * 0.0022, -uTime * 0.0012, uTime * 0.0018);
        vec3 warp = vec3(
          fbm(pBase + vec3(1.4, 2.8, 0.7)),
          fbm(pBase + vec3(5.2, 1.3, 3.9)),
          fbm(pBase + vec3(2.9, 6.1, 4.4))
        );
        float inkLarge = fbm(pBase + (warp - 0.5) * 1.35);
        float inkMed   = fbm(pBase * 2.4 - (warp - 0.5) * 0.85);
        float inkContrast = smoothstep(0.28, 0.82, inkLarge * 0.65 + inkMed * 0.35);

        // Multiplicative sumi-ink pooling gives REAL painterly dark/light tonal structure!
        col *= mix(0.68, 1.24, inkContrast);

        // 2. Subtle directional handmade Washi paper fiber texture (fine spatial frequency)
        float fiberA = noise3(vec3(d.x * 46.0, d.y * 14.0, d.z * 46.0));
        float fiberB = noise3(vec3(d.x * 16.0, d.y * 44.0, d.z * 16.0));
        float washi = (fiberA * 0.55 + fiberB * 0.45 - 0.5) * 0.014 * (0.5 + 0.5 * uWideSkyBlend);
        col += vec3(0.08, 0.13, 0.22) * washi;

        // 3. Sweeping Amanogawa (Milky Way River of Heaven) diagonal ink-and-gold silk sweep!
        float galCurve = d.y - (0.24 + 0.14 * sin(d.x * 2.1 + 0.4));
        float galAxis = d.x * 0.34 + d.z * 0.24 - galCurve * 0.88;
        float galBand = exp(-galAxis * galAxis * 4.4) * smoothstep(-0.04, 0.28, elev);
        float galCore = exp(-galAxis * galAxis * 14.0) * smoothstep(0.02, 0.32, elev);
        float cosmosVis = mix(0.30, 1.0, max(uSkyReveal, uWideSkyBlend));
        col += hanadaMist * (0.28 + galBand * 1.25 + galCore * 0.55) * inkContrast * uNebulaStrength * cosmosVis * 0.62;
        // Whisper-warm antique gold mineral mist tucked inside the Milky Way spine
        col += vec3(0.036, 0.028, 0.014) * galCore * inkMed * uNebulaStrength * cosmosVis * 0.55;

        // Sparse antique Kinpaku mineral-gold micro-flecks nestled inside the Milky Way ink folds!
        // Smooth circular sub-cell dot (NEVER hard 3D voxel square blocks!)
        vec3 fleckGrid = d * 195.0;
        vec3 fleckCell = floor(fleckGrid);
        vec3 fleckLocal = fract(fleckGrid) - 0.5;
        float fleckRnd = hash3(fleckCell);
        float fleckDot = exp(-dot(fleckLocal, fleckLocal) * 42.0);
        float fleckMask = step(0.9968, fleckRnd) * fleckDot * smoothstep(0.42, 0.86, inkMed) * (0.35 + 0.65 * galBand) * cosmosVis;
        float fleckTwinkle = 0.72 + 0.28 * sin(uTime * 1.3 + fleckRnd * 50.0);
        col += vec3(0.56, 0.41, 0.16) * fleckMask * fleckTwinkle * 0.48;

        // 4. Kyoto horizon sodium-amber + blue-hour mist underglow (attenuates cleanly with altitude)
        float horizon = (elev - 0.008) * 6.2;
        float horBand = exp(-horizon * horizon);
        vec3 cityAmber = vec3(0.115, 0.056, 0.022);
        vec3 cityIndigoMist = vec3(0.024, 0.046, 0.084);
        col += mix(cityAmber, cityIndigoMist, inkMed * 0.62 + uWideSkyBlend * 0.30)
             * horBand * (0.45 + 0.55 * inkContrast) * uCityGlow * 0.68;

        // Subtle atmospheric overcast mist when standing down in the rainy alley
        float rainVeil = (1.0 - uSkyReveal) * smoothstep(0.04, 0.55, elev) * inkContrast * 0.015;
        col += vec3(0.020, 0.036, 0.064) * rainVeil * uCityGlow;

        // Gentle edge tonal framing & fine 35mm film dither (zero gradient banding!)
        float grain = (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.0045;
        col += grain;

        gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
      }
    `})}function ru(){return new zi({transparent:!0,depthWrite:!1,blending:1,side:2,uniforms:{uTime:{value:0},uIntensity:{value:.72},uWideSkyBlend:{value:0}},vertexShader:`
      attribute vec3  aWorldPos;
      attribute vec3  aColor;
      attribute float aSize;
      attribute float aSeed;
      attribute float aBoost;

      uniform float uTime;
      uniform float uWideSkyBlend;
      varying vec2  vUv;
      varying vec3  vColor;
      varying float vFade;
      varying float vSeed;
      varying float vBoost;

      void main() {
        vUv = uv;
        vColor = pow(max(aColor, vec3(0.001)), vec3(2.2));
        vSeed = aSeed;
        vBoost = aBoost;

        vec3 wp = aWorldPos;
        wp.x += sin(uTime * 0.06 + aSeed * 10.0) * 3.5;
        wp.y += cos(uTime * 0.05 + aSeed * 14.0) * 1.4;

        vec4 mvCenter = modelViewMatrix * vec4(wp, 1.0);
        float d = max(1.0, -mvCenter.z);
        float nearClear = smoothstep(32.0, 120.0, d);
        float farKeep   = 1.0 - smoothstep(1350.0, 2200.0, d);
        vFade = nearClear * farKeep;

        float wideGrow = mix(1.0, 1.24, uWideSkyBlend);
        // Non-circular painterly brush stretch driven by seed!
        float ang = aSeed * 6.28318;
        float ca = cos(ang), sa = sin(ang);
        vec2 stretched = vec2(position.x * 1.38, position.y * 0.84) * aSize * wideGrow;
        mvCenter.xy += vec2(stretched.x * ca - stretched.y * sa, stretched.x * sa + stretched.y * ca);
        gl_Position = projectionMatrix * mvCenter;
      }
    `,fragmentShader:`
      uniform float uTime;
      uniform float uIntensity;
      uniform float uWideSkyBlend;
      varying vec2  vUv;
      varying vec3  vColor;
      varying float vFade;
      varying float vSeed;
      varying float vBoost;

      float h21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }
      float n2(vec2 p) {
        vec2 i = floor(p); vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(h21(i), h21(i + vec2(1,0)), f.x),
          mix(h21(i + vec2(0,1)), h21(i + vec2(1,1)), f.x),
          f.y
        );
      }

      void main() {
        vec2 uv = vUv - 0.5;
        // Organic ink-wash distortion so realm territories NEVER look like 8 circular radar blobs!
        float w1 = n2(vUv * 3.4 + vec2(vSeed * 8.0 + uTime * 0.008, vSeed * 4.0));
        float w2 = n2(vUv * 7.2 - vec2(vSeed * 5.0, uTime * 0.006));
        vec2 warped = uv + vec2(w1 - 0.5, w2 - 0.5) * 0.19;
        float r = length(warped);
        if (r > 0.5) discard;

        float body = exp(-r * r * 9.5) * (0.45 + 0.55 * smoothstep(0.22, 0.82, w1 * 0.62 + w2 * 0.38));
        float baseAlpha = mix(0.085, 0.145, uWideSkyBlend);
        float a = body * vFade * baseAlpha * vBoost * uIntensity;
        if (a < 0.003) discard;
        // Soft mineral pigment veil blended smoothly over Aizome indigo
        gl_FragColor = vec4(vColor * 0.52, clamp(a, 0.0, 0.24));
      }
    `})}function iu(){return new zi({transparent:!0,depthWrite:!1,blending:2,uniforms:{uTime:{value:0},uPixelRatio:{value:Math.min(window.devicePixelRatio||1,2)},uGlow:{value:.92},uZoneDim:{value:1},uFocalDist:{value:120},uSkyReveal:{value:.35},uWideSkyBlend:{value:0}},vertexShader:`
      attribute float aSize;
      attribute float aPhase;
      attribute vec3  aColor;
      attribute float aMag;
      attribute float aKind; // 0 = sky dust, 1 = rising golden street ember, 2 = deep dust

      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uZoneDim;
      uniform float uSkyReveal;
      uniform float uWideSkyBlend;

      varying float vAlpha;
      varying vec3  vColor;
      varying float vBokeh;

      void main() {
        vec3 p = position;
        if (aKind > 0.5 && aKind < 1.5) {
          float rise = mod(p.y + uTime * (2.4 + aPhase * 2.8), 165.0);
          p.y = 6.0 + rise;
          p.x += sin(uTime * 0.42 + aPhase * 12.0 + rise * 0.03) * 2.8;
          p.z += cos(uTime * 0.36 + aPhase * 9.0 + rise * 0.025) * 2.8;
        } else {
          float drift = uTime * 0.12;
          p.y += sin(drift + aPhase * 6.283) * 0.45;
          p.x += cos(drift * 0.7 + aPhase * 4.7) * 0.40;
        }

        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float dist = -mv.z;
        if (dist < 1.8) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          gl_PointSize = 0.0;
          vAlpha = 0.0;
          vBokeh = 0.0;
          return;
        }

        float closeBokeh = 1.0 - smoothstep(14.0, 56.0, dist);
        vBokeh = closeBokeh * 0.80;

        float nearFade = smoothstep(2.5, 14.0, dist);
        float farFade = 1.0 - smoothstep(1250.0, 2200.0, dist);
        float twinkle = 0.88 + 0.12 * sin(uTime * (0.7 + aPhase * 1.1) + aPhase * 23.0);

        float isEmber = step(0.5, aKind) * (1.0 - step(1.5, aKind));
        float emberFade = isEmber > 0.5
          ? smoothstep(6.0, 22.0, p.y) * (1.0 - smoothstep(115.0, 165.0, p.y))
          : mix(0.24, 0.72, uSkyReveal);
        // Stay clearly subordinate to dedicated constellation stars in wide view!
        float subWide = isEmber > 0.5 ? (1.0 - uWideSkyBlend * 0.55) : mix(0.82, 0.52, uWideSkyBlend);

        vAlpha = twinkle * nearFade * farFade * aMag * emberFade * subWide * mix(uZoneDim, 1.0, isEmber * 0.3);
        vColor = aColor;

        float ptSz = aSize * uPixelRatio * (195.0 / dist) * (1.0 + closeBokeh * 1.8);
        gl_PointSize = clamp(ptSz, 0.9, 14.0);
        gl_Position = projectionMatrix * mv;
      }
    `,fragmentShader:`
      uniform float uGlow;
      varying float vAlpha;
      varying vec3  vColor;
      varying float vBokeh;

      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv);
        if (d > 0.5) discard;
        float crisp = exp(-d * d * 38.0) + exp(-d * d * 10.0) * 0.16;
        float bokehDisc = (1.0 - smoothstep(0.30, 0.50, d)) * 0.44;
        float shape = mix(crisp, bokehDisc, vBokeh);
        gl_FragColor = vec4(vColor, shape * vAlpha * uGlow);
      }
    `})}function au(){return new zi({transparent:!0,depthWrite:!1,blending:2,uniforms:{uTime:{value:0},uPixelRatio:{value:Math.min(window.devicePixelRatio||1,2)},uWideSkyBlend:{value:0},uSkyReveal:{value:.35},uZoneBlend:{value:0},uFocusBlend:{value:0},uHoverConst:{value:-1},uActiveZone:{value:-1},uKeepOpenSky:{value:0}},vertexShader:`
      attribute float aTier;      // 2.0 = primary major anchor/backbone, 1.0 = secondary, 0.0 = tertiary
      attribute vec3  aCoreCol;   // deterministic spectral core tint (blue-white / gofun / kinpaku / kohaku)
      attribute vec3  aRealmCol;  // subtle realm mineral pigment for outer halo only!
      attribute float aPhase;
      attribute float aKnown;
      attribute float aConstIdx;

      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uWideSkyBlend;
      uniform float uSkyReveal;
      uniform float uZoneBlend;
      uniform float uFocusBlend;
      uniform float uHoverConst;
      uniform float uActiveZone;
      uniform float uKeepOpenSky;

      varying float vTier;
      varying vec3  vCoreCol;
      varying vec3  vRealmCol;
      varying float vAlpha;
      varying float vPulse;

      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float d = -mv.z;
        if (d < 8.0) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          gl_PointSize = 0.0;
          vAlpha = 0.0;
          return;
        }

        float isHoverFam = 1.0 - step(0.5, abs(aConstIdx - uHoverConst));
        float isZoneFam  = 1.0 - step(0.5, abs(aConstIdx - uActiveZone));

        vTier = max(aTier, isHoverFam * 2.0);
        vec3 kinGold = vec3(1.0, 0.88, 0.56);
        vCoreCol = mix(aCoreCol, kinGold, max(aKnown * 0.72, isHoverFam * 0.85));
        vRealmCol = mix(aRealmCol, kinGold, isHoverFam * 0.55);
        vPulse = 0.965 + 0.035 * sin(uTime * 0.85 + aPhase * 31.4);

        // Screen-space consistent star sizing across d = 180..1050 (crisp diamonds at rest; hover blooms warmly!)
        float distNorm = clamp(820.0 / max(d, 140.0), 0.76, 1.44);
        float pxSize = aTier > 1.5
          ? mix(13.0, 18.8, uWideSkyBlend) * distNorm
          : aTier > 0.5
            ? mix(7.6, 10.2, uWideSkyBlend) * distNorm
            : mix(4.0, 4.8, uWideSkyBlend) * distNorm;
        pxSize *= (1.0 + isHoverFam * 0.48);

        gl_PointSize = clamp(pxSize * uPixelRatio, 2.0, 46.0 * uPixelRatio);

        float glyphHandOff = smoothstep(130.0, 270.0, d);
        float widePresence = max(glyphHandOff, uWideSkyBlend * (aTier > 1.5 ? 1.0 : aTier > 0.5 ? 0.82 : 0.48));
        float tierVis = aTier > 1.5 ? 1.0 : (aTier > 0.5 ? mix(0.78, 0.68, uWideSkyBlend) : mix(0.58, 0.40, uWideSkyBlend));
        float skyVis = mix(0.24, 1.0, max(uSkyReveal, uWideSkyBlend));
        // Fluid open-sky fractal mode keeps distant cosmos softly breathing at 0.28; Depth Corridor isolates to 0.00!
        float outerKeep = mix(0.0, 0.28, uKeepOpenSky) * (1.0 - isZoneFam);
        float zoneClear = mix(1.0, outerKeep, smoothstep(0.0, 0.75, uZoneBlend));
        float hoverDimOthers = mix(1.0, mix(0.68, 1.32, isHoverFam), step(-0.5, uHoverConst) * (1.0 - uZoneBlend));
        vAlpha = clamp(widePresence * tierVis * skyVis * zoneClear * hoverDimOthers * (1.0 - uFocusBlend * 0.88), 0.0, 1.0);
        gl_Position = projectionMatrix * mv;
      }
    `,fragmentShader:`
      varying float vTier;
      varying vec3  vCoreCol;
      varying vec3  vRealmCol;
      varying float vAlpha;
      varying float vPulse;

      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float r = length(uv);
        if (r > 0.5) discard;

        // Sharp incandescent core (3-5px inside 24px sprite for primary, tighter for secondary/tertiary)
        float coreK = vTier > 1.5 ? 92.0 : (vTier > 0.5 ? 58.0 : 40.0);
        float core  = exp(-r * r * coreK);
        // Subtle 4-point optical diffraction spikes ONLY on primary major stars
        float spike = 0.0;
        if (vTier > 1.5) {
          float sx = exp(-abs(uv.y) * 44.0) * exp(-abs(uv.x) * 6.8);
          float sy = exp(-abs(uv.x) * 44.0) * exp(-abs(uv.y) * 6.8);
          spike = (sx + sy) * 0.46;
        }
        // Soft realm-mineral outer halo (preserves bright ivory/gold core!)
        float halo = exp(-r * r * (vTier > 1.5 ? 11.5 : 16.0)) * (vTier > 1.5 ? 0.42 : 0.24);

        vec3 col = vCoreCol * (core * 1.45 + spike * 0.85) + mix(vRealmCol, vCoreCol, 0.32) * halo;
        float a = clamp((core + spike * 0.72 + halo) * vAlpha * vPulse, 0.0, 1.0);
        if (a < 0.008) discard;
        gl_FragColor = vec4(col, a);
      }
    `})}function ou(){return new zi({transparent:!0,depthWrite:!1,blending:2,side:2,uniforms:{uResolution:{value:new U(1728,996)},uPixelRatio:{value:Math.min(window.devicePixelRatio||1,2)},uWideSkyBlend:{value:0},uOpacity:{value:.88},uZoneBlend:{value:0},uFocusBlend:{value:0},uSkyReveal:{value:.35},uHoverConst:{value:-1},uKeepOpenSky:{value:0}},vertexShader:`
      attribute vec3  aOther;   // adjacent curve endpoint to compute exact screen-space tangent
      attribute float aSide;    // -1.0 or +1.0 ribbon edge
      attribute float aT;       // 0..1 along curved stroke for calligraphic taper!
      attribute float aMajor;   // 1.0 = one of 24 major constellations, 0.0 = secondary
      attribute vec3  aColor;   // realm mineral tint
      attribute float aConstIdx;

      uniform vec2  uResolution;
      uniform float uPixelRatio;
      uniform float uWideSkyBlend;
      uniform float uHoverConst;

      varying float vSide;
      varying float vT;
      varying float vMajor;
      varying vec3  vColor;
      varying float vDistFade;
      varying float vHoverFam;

      void main() {
        vec4 clipA = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        vec4 clipB = projectionMatrix * modelViewMatrix * vec4(aOther, 1.0);

        float camD = -(modelViewMatrix * vec4(position, 1.0)).z;
        vDistFade = smoothstep(26.0, 85.0, camD) * (1.0 - smoothstep(1450.0, 2200.0, camD));
        float isHov = 1.0 - step(0.5, abs(aConstIdx - uHoverConst));
        vHoverFam = isHov;

        vec2 ndcA = clipA.xy / max(0.001, clipA.w);
        vec2 ndcB = clipB.xy / max(0.001, clipB.w);
        vec2 dirPx = (ndcB - ndcA) * uResolution * 0.5;
        float lenPx = length(dirPx);
        vec2 tang = lenPx > 0.0001 ? (dirPx / lenPx) : vec2(1.0, 0.0);
        vec2 perp = vec2(-tang.y, tang.x);

        // Calligraphic brush profile: tapered tips, supple swell in body (blooms gracefully on hover!)
        float taper = 0.28 + 0.72 * sin(clamp(aT, 0.0, 1.0) * 3.14159265);
        float majorPx = mix(3.2, 4.6, uWideSkyBlend) * taper;
        float minorPx = mix(2.2, 2.2, uWideSkyBlend) * taper;
        float halfWpx = mix(minorPx, majorPx, max(aMajor, isHov)) * (0.5 + isHov * 0.25);

        vec2 offsetNdc = perp * aSide * (halfWpx * 2.0 / uResolution);
        clipA.xy += offsetNdc * clipA.w;
        gl_Position = clipA;

        vSide = aSide;
        vT = aT;
        vMajor = aMajor;
        vColor = aColor;
      }
    `,fragmentShader:`
      uniform float uWideSkyBlend;
      uniform float uOpacity;
      uniform float uZoneBlend;
      uniform float uFocusBlend;
      uniform float uSkyReveal;
      uniform float uHoverConst;
      uniform float uKeepOpenSky;

      varying float vSide;
      varying float vT;
      varying float vMajor;
      varying vec3  vColor;
      varying float vDistFade;
      varying float vHoverFam;

      void main() {
        float y = abs(vSide);
        float core = exp(-y * y * 13.0);
        float halo = exp(-y * y * 3.0) * 0.42;
        float endFade = smoothstep(0.0, 0.06, vT) * (1.0 - smoothstep(0.94, 1.0, vT));

        // Fluid celestial harmony: both major & secondary star figures weave continuously across Amanogawa!
        float tierOp = vMajor > 0.5
          ? mix(0.62, 0.86, uWideSkyBlend)
          : mix(0.36, 0.26, uWideSkyBlend);
        tierOp = mix(tierOp, 1.15, vHoverFam);
        float outerRibbonKeep = mix(0.0, 0.16, uKeepOpenSky);
        float zoneFade = mix(1.0, outerRibbonKeep, uZoneBlend);
        float vis = vDistFade * endFade * tierOp * uOpacity * mix(0.18, 1.0, max(uSkyReveal, uWideSkyBlend))
                  * zoneFade * (1.0 - uFocusBlend * 0.92);
        if (vis < 0.008) discard;

        vec3 kinpakuIvory = vec3(0.95, 0.88, 0.72);
        vec3 kinGold = vec3(1.0, 0.84, 0.48);
        vec3 col = mix(vColor, kinpakuIvory, 0.44 + core * 0.46);
        col = mix(col, kinGold, vHoverFam * 0.72);
        float a = clamp((core * 0.88 + halo) * vis, 0.0, 0.96);
        gl_FragColor = vec4(col, a);
      }
    `})}function su(e){return new zi({transparent:!0,depthWrite:!1,side:2,uniforms:{uAtlas:{value:e},uTime:{value:0},uFocusIdx:{value:-1},uHoverIdx:{value:-1},uFocusFamily:{value:-1},uFocusBlend:{value:0},uActiveZone:{value:-1},uZoneBlend:{value:0},uLensMode:{value:0},uGlobalScale:{value:1},uGoldGlow:{value:1.1},uFocalDist:{value:85},uFogFar:{value:1400},uSkyReveal:{value:.35},uWideSkyBlend:{value:0},uSentenceKi:{value:-1},uKeepOpenSky:{value:0},uClear:{value:new U(9,-9)},uBar:{value:new W(9,9,9)}},vertexShader:`
      attribute vec4  aUvRect;
      attribute vec4  aMeta;       // x: starIdx, y: constIdx, z: masteryStage, w: baseScale
      attribute vec3  aWorldPos;
      attribute vec2  aRoles;      // x: tier (0=core, 1=sibling), y: isFoundational

      uniform float uTime;
      uniform float uFocusIdx;
      uniform float uHoverIdx;
      uniform float uFocusFamily;
      uniform float uFocusBlend;
      uniform float uActiveZone;
      uniform float uZoneBlend;
      uniform float uLensMode;
      uniform float uGlobalScale;
      uniform float uFocalDist;
      uniform float uFogFar;
      uniform float uSkyReveal;
      uniform float uWideSkyBlend;
      uniform float uSentenceKi;
      uniform float uKeepOpenSky;
      uniform vec3 uBar;            // the family's own bar on a wide glass: left, right, lower edge
      uniform vec2 uClear;          // the glass that is free for kanji: below the rows at the top, above the controls at the foot (clip space)

      varying vec2  vUv;
      varying vec4  vUvRect;
      varying vec2  vQuadUv;
      varying float vMastery;
      varying float vFound;
      varying float vCamDist;
      varying float vDepthFade;
      varying float vHover;
      varying float vFocusDim;
      varying float vTier;
      varying float vInZone;
      varying float vLensGlow;
      varying float vCoc;
      varying float vWarmCity;
      varying float vEdgeFeather;
      varying float vFrontFade;
      varying float vSentLit;
      varying float vWideBlend;

      void main() {
        vUv = aUvRect.xy + uv * aUvRect.zw;
        vUvRect = aUvRect;
        vQuadUv = uv;
        vMastery = aMeta.z;
        vTier  = aRoles.x;
        vFound = aRoles.y;
        vWideBlend = uWideSkyBlend;

        float isSelf  = 1.0 - step(0.5, abs(aMeta.x - uFocusIdx));
        float isHover = 1.0 - step(0.5, abs(aMeta.x - uHoverIdx));
        float isSent  = 1.0 - step(0.5, abs(aMeta.x - uSentenceKi));
        float sameFam = 1.0 - step(0.5, abs(aMeta.y - uFocusFamily));
        float inZone  = 1.0 - step(0.5, abs(aMeta.y - uActiveZone));
        vHover = isHover;
        vSentLit = isSent;
        vInZone = inZone * uZoneBlend;

        vec3 wp = aWorldPos;
        float ph = aMeta.x * 0.713;
        float breath = mix(1.0, 0.12, vInZone);
        wp.y += sin(uTime * 0.42 + ph) * 0.12 * breath;
        wp.x += cos(uTime * 0.34 + ph * 1.3) * 0.08 * breath;

        vWarmCity = (1.0 - smoothstep(130.0, 240.0, wp.y)) * (1.0 - uZoneBlend);

        vec4 mvCenter = modelViewMatrix * vec4(wp, 1.0);
        float camDist = -mvCenter.z;
        vCamDist = camDist;

        if (camDist < 1.5) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          return;
        }

        // Optical Circle-of-Confusion: tight optical rack-focus in Depth Corridors; crisp open depth in Fractal Galaxy!
        float zoneSpread = mix(28.0, 140.0, uKeepOpenSky);
        float focalSpread = mix(185.0, zoneSpread, vInZone);
        float signedDelta = camDist - uFocalDist;
        float defocus = abs(signedDelta) / focalSpread;
        float nearDefocus = (1.0 - smoothstep(6.0, 18.0, camDist)) * 0.65 * (1.0 - isHover);
        vCoc = clamp(max(smoothstep(0.18, 1.15, defocus) * mix(0.52, mix(0.94, 0.38, uKeepOpenSky), vInZone), nearDefocus), 0.0, 1.0);

        // Foreground planes dissolve cleanly ONLY in Depth Corridors (keep full spiral crisp in Fractal Galaxy!)
        float frontClear = 1.0 - smoothstep(8.0, 25.0, -signedDelta) * mix(0.97, 0.15, uKeepOpenSky);
        vFrontFade = mix(1.0, frontClear, vInZone);

        // Lens mode: All / Foundations / Known (strictly real learner record!)
        float isOwned = step(0.25, vMastery);
        float lensKeep = 1.0;
        float lensBoost = 0.0;
        if (uLensMode > 0.5 && uLensMode < 1.5) {
          lensKeep  = mix(0.06, 1.0, vFound);
          lensBoost = vFound * 0.80;
        } else if (uLensMode > 1.5) {
          lensKeep  = mix(0.06, 1.0, isOwned);
          lensBoost = isOwned * 0.88;
        }
        vLensGlow = max(lensBoost, isSent * 1.1);

        // Mend #12 fix: open-sky kanji remain approachable down to camDist = 5.5!
        float nearFade = smoothstep(4.5, 13.5, camDist);
        float focusNearClear = mix(1.0, smoothstep(14.0, 36.0, camDist), uFocusBlend);
        float zoneNearClear  = mix(1.0, smoothstep(55.0, 160.0, camDist), uZoneBlend * (1.0 - inZone));
        float depthFalloff = mix(
          clamp(480.0 / (camDist + 145.0), 0.20, 1.0),
          clamp(1.0 - abs(signedDelta) / 114.0, 0.16, 1.0),
          vInZone
        );
        // Clean hand-off in wide view: detailed kanji glyphs recede cleanly past d=340 so stars+anchors shine!
        float wideGlyphFade = mix(1.0, 1.0 - smoothstep(260.0, 480.0, camDist), (1.0 - vInZone) * (1.0 - isSent) * uWideSkyBlend);
        float farFade = 1.0 - smoothstep(uFogFar * 0.55, uFogFar, camDist);
        float skyMiegakure = mix(mix(0.26, 1.0, uSkyReveal), 1.0, max(vInZone, isSent));
        vDepthFade = nearFade * focusNearClear * zoneNearClear * depthFalloff * clamp(farFade, 0.18, 1.0) * skyMiegakure * wideGlyphFade;

        // V11: Clean complete isolation inside a Zone (non-zone kanji fade completely to 0.0!)
        float zoneDim = mix(1.0, inZone, smoothstep(0.0, 0.82, uZoneBlend));
        float famKeep = mix(0.0, 0.03, sameFam);   // behind an open kanji its family is a breath, not a second layer of writing
        vFocusDim = zoneDim * mix(1.0, famKeep, uFocusBlend) * mix(lensKeep, 1.0, max(vInZone * 0.75, isSent));

        float farCompact = mix(1.0, 0.88, smoothstep(190.0, 400.0, camDist) * (1.0 - vInZone));
        // Clear major/minor typographic hierarchy in mid-sky; balanced stately symmetry inside Zones!
        float tierScale = mix(1.12, 0.82, vTier * (1.0 - vInZone));
        float baseMetaSz = mix(aMeta.w, 3.05, vInZone * 0.78);
        float rawSz = baseMetaSz * uGlobalScale * farCompact * tierScale * (1.0 + isHover * 0.24 + isSent * 0.34 + lensBoost * 0.18);
        // Relaxed angular clamp in Zones & close-ups so kanji are genuinely commanding and crystal-readable!
        float maxAng = mix(mix(0.135, 0.24, isHover), 0.195, vInZone);
        float sz = min(rawSz, camDist * maxAng);
        sz *= mix(1.0, mix(0.60, 1.38, inZone), uZoneBlend);
        sz *= mix(1.0, 0.62, uFocusBlend);
        sz *= (1.0 - isSelf * smoothstep(0.10, 0.45, uFocusBlend));

        // a kanji that slides under a row of controls fades out whole; it is never cut in half by it
        float midY = projectionMatrix[1][1] * mvCenter.y / camDist;
        float halfY = projectionMatrix[1][1] * sz * 0.42 / camDist;
        float freeF = (1.0 - smoothstep(uClear.x - 0.01, uClear.x + 0.06, midY + halfY)) * smoothstep(uClear.y - 0.06, uClear.y + 0.01, midY - halfY);
        float midX = projectionMatrix[0][0] * mvCenter.x / camDist;
        float halfX = projectionMatrix[0][0] * sz * 0.42 / camDist;
        freeF *= 1.0 - step(uBar.x, midX + halfX) * step(midX - halfX, uBar.y) * smoothstep(uBar.z - 0.01, uBar.z + 0.05, midY + halfY);
        mvCenter.xy += position.xy * sz;
        vec4 clip = projectionMatrix * mvCenter;
        float ndcX = clip.x / max(0.001, clip.w);
        float ndcY = clip.y / max(0.001, clip.w);
        float topF   = 1.0 - smoothstep(0.76, 0.94, ndcY);
        float botF   = smoothstep(-0.95, -0.78, ndcY);
        float rightF = 1.0 - smoothstep(0.74, 0.86, ndcX);   // (the rail of heights has its names there)
        vEdgeFeather = mix(topF * botF * rightF, 1.0, vInZone) * freeF;
        gl_Position = clip;
      }
    `,fragmentShader:`
      uniform sampler2D uAtlas;
      uniform float uTime;
      uniform float uGoldGlow;

      varying vec2  vUv;
      varying vec4  vUvRect;
      varying vec2  vQuadUv;
      varying float vMastery;
      varying float vFound;
      varying float vCamDist;
      varying float vDepthFade;
      varying float vHover;
      varying float vFocusDim;
      varying float vTier;
      varying float vInZone;
      varying float vLensGlow;
      varying float vCoc;
      varying float vWarmCity;
      varying float vEdgeFeather;
      varying float vFrontFade;
      varying float vSentLit;
      varying float vWideBlend;

      float sampleGlyph(vec2 uv) {
        vec2 c = clamp(uv, vUvRect.xy + vUvRect.zw * 0.04, vUvRect.xy + vUvRect.zw * 0.96);
        return texture2D(uAtlas, c).a;
      }

      void main() {
        float sharpA = texture2D(uAtlas, vUv).a;
        float effCoc = vCoc * (1.0 - max(vHover, vSentLit) * 0.78);
        float glyphA = sharpA;

        if (effCoc > 0.06) {
          vec2 r1 = vUvRect.zw * (0.014 * effCoc);
          vec2 r2 = vUvRect.zw * (0.026 * effCoc);
          float bA = sharpA * 0.26
            + (sampleGlyph(vUv + vec2( r1.x, 0.0)) + sampleGlyph(vUv + vec2(-r1.x, 0.0))
             + sampleGlyph(vUv + vec2(0.0,  r1.y)) + sampleGlyph(vUv + vec2(0.0, -r1.y))) * 0.115
            + (sampleGlyph(vUv + vec2( r2.x,  r2.y)) + sampleGlyph(vUv + vec2(-r2.x,  r2.y))
             + sampleGlyph(vUv + vec2( r2.x, -r2.y)) + sampleGlyph(vUv + vec2(-r2.x, -r2.y))) * 0.070;
          glyphA = mix(sharpA, bA, effCoc * 0.86);
        }

        vec2 cUv = vQuadUv - 0.5;
        float rad = length(cUv);
        float starCore = exp(-rad * rad * 72.0);
        float isOwned   = step(0.75, vMastery);
        float isFragile = step(0.25, vMastery) * (1.0 - isOwned);

        float starBlend = smoothstep(185.0, 320.0, vCamDist) * (1.0 - vInZone) * (1.0 - vSentLit * 0.85);
        // Crisp 4-tap local dark ink backing behind sharp/in-zone strokes so kanji read with razor contrast!
        float inkBacking = 0.0;
        if (effCoc < 0.35 && starBlend < 0.5) {
          vec2 bo = vUvRect.zw * 0.016;
          inkBacking = max(max(sampleGlyph(vUv + vec2(bo.x, 0.0)), sampleGlyph(vUv - vec2(bo.x, 0.0))),
                           max(sampleGlyph(vUv + vec2(0.0, bo.y)), sampleGlyph(vUv - vec2(0.0, bo.y))));
        }
        float alpha = mix(max(glyphA, inkBacking * 0.52 * (0.45 + 0.55 * vInZone)), starCore * 0.82, starBlend);
        if (alpha < 0.014 || vEdgeFeather < 0.01 || vFrontFade < 0.015) discard;

        // V11 Bold High-Contrast Gofun Ivory (#F6F2E8), Moonlit Slate (#8AA3C0) & Kinpaku Gold (#F2D27C)
        vec3 gofunIvory  = vec3(0.965, 0.945, 0.900);
        vec3 moonSlate   = vec3(0.54, 0.64, 0.76);
        vec3 lanternWarm = vec3(0.92, 0.68, 0.40);

        float nearFocus = 1.0 - clamp(effCoc * 0.82, 0.0, 1.0);
        float tierLift  = max(vFound * 0.80, max(vInZone * 0.96, max(vHover, vSentLit)));
        vec3 baseCol = mix(moonSlate, gofunIvory, clamp(nearFocus * (0.42 + 0.58 * tierLift), 0.0, 1.0));
        baseCol = mix(baseCol, lanternWarm, vWarmCity * 0.26);

        // Owned antique kinpaku gold vs fragile warm amber breathing pulse!
        float shimmer = 0.96 + 0.04 * sin(uTime * 1.0 + vUv.x * 28.0);
        float fragilePulse = 0.74 + 0.26 * sin(uTime * 2.4 + vUv.y * 19.0);
        vec3 kinpakuCol = vec3(0.96, 0.83, 0.54) * shimmer * (0.94 + 0.12 * uGoldGlow);
        vec3 fragileCol = vec3(0.88, 0.56, 0.32) * fragilePulse;

        float goldAmt = clamp(isOwned * 0.94 + vFound * 0.14 + vLensGlow * 0.55, 0.0, 1.0);
        vec3 col = mix(baseCol, kinpakuCol, goldAmt * mix(0.55, 1.0, nearFocus));
        col = mix(col, fragileCol, isFragile * 0.85);

        // Apply subtle dark-indigo ink outline ONLY where backing extends outside the crisp stroke core
        vec3 darkInk = vec3(0.008, 0.018, 0.042);
        col = mix(darkInk, col, smoothstep(0.08, 0.42, mix(glyphA, 1.0, starBlend)));

        float halo = exp(-rad * rad * 13.0) * (0.09 * goldAmt * uGoldGlow + 0.03 * (1.0 - vTier) + vSentLit * 0.32 + vInZone * nearFocus * 0.06) * (1.0 - starBlend);
        col += mix(moonSlate, kinpakuCol, max(goldAmt, vSentLit)) * halo;
        col = min(col, vec3(0.99, 0.96, 0.90));
        col = mix(col, vec3(1.05, 0.94, 0.72), max(vHover * 0.72, vSentLit * 0.88));

        // Disciplined luminance separation so major/foundational glyphs & active Zones lead boldly!
        float maQuiet = mix(mix(0.54, 1.0, max(vFound, max(isOwned, isFragile))), 1.0, max(vInZone, max(vHover, vSentLit)));
        float tierBright = mix(1.0, 0.76, vTier) * maQuiet;
        float cocSoft = mix(1.0, mix(0.62, 0.38, vInZone), effCoc);
        float finalA = (alpha * tierBright * cocSoft + halo * 0.34) * vDepthFade * vFocusDim * vEdgeFeather * vFrontFade;
        finalA = clamp(finalA + max(vHover, vSentLit) * sharpA * 0.52, 0.0, 1.0);

        gl_FragColor = vec4(col, finalA);
      }
    `})}function cu(e){return new zi({transparent:!0,depthWrite:!1,side:2,uniforms:{uAtlas:{value:e},uTime:{value:0},uFocusBlend:{value:0},uActiveZone:{value:-1},uZoneBlend:{value:0},uWordRange:{value:210},uGoldGlow:{value:1.1},uFocalDist:{value:85},uWideSkyBlend:{value:0}},vertexShader:`
      attribute vec4 aUvRect;
      attribute vec3 aWorldPos;
      attribute vec4 aMeta;      // x: width, y: height, z: kind (0=everyday, 1=gold/rising, 2=kana, 3=grammar), w: constIdx
      attribute float aShow;     // 0..1: a rising word steps back where another, or a roof, stands in its place

      uniform float uTime;
      uniform float uFocusBlend;
      uniform float uActiveZone;
      uniform float uZoneBlend;
      uniform float uWordRange;
      uniform float uFocalDist;
      uniform float uWideSkyBlend;

      varying vec2  vUv;
      varying float vKind;
      varying float vAlpha;

      void main() {
        vUv = aUvRect.xy + uv * aUvRect.zw;
        vKind = aMeta.z;

        float inZone = 1.0 - step(0.5, abs(aMeta.w - uActiveZone));

        vec3 wp = aWorldPos;
        float ph = aWorldPos.x * 0.07 + aWorldPos.z * 0.05;
        float isStream = step(1.5, aMeta.z);
        float isRising = step(-2.5, aMeta.w) * step(aMeta.w, -1.5);
        float breath = mix(1.0, 0.16, inZone * uZoneBlend);

        float riseEnv = 1.0;
        if (isRising > 0.5) {
          float speed = 1.65 + fract(abs(ph)) * 1.25;
          float cycle = mod(wp.y - 30.0 + uTime * speed, 124.0);
          wp.y = 30.0 + cycle;
          wp.x += sin(uTime * 0.26 + ph + cycle * 0.038) * 2.2;
          wp.z += cos(uTime * 0.22 + ph + cycle * 0.028) * 1.8;
          riseEnv = smoothstep(0.0, 16.0, cycle) * (1.0 - smoothstep(94.0, 124.0, cycle));
        } else {
          wp.x += sin(uTime * 0.22 + ph) * mix(0.06, 0.9, isStream) * breath;
          wp.y += cos(uTime * 0.26 + ph) * mix(0.05, 0.5, isStream) * breath;
        }

        vec4 mvCenter = modelViewMatrix * vec4(wp, 1.0);
        float d = -mvCenter.z;
        if (d < 2.2) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          return;
        }

        float isSpecial = step(0.5, aMeta.z);
        float isKana = step(1.5, aMeta.z) * (1.0 - step(2.5, aMeta.z));
        float isGram = step(2.5, aMeta.z);
        float maxD = mix(uWordRange * 0.65, uWordRange * 1.0, isSpecial)
          + isGram * 240.0
          + isRising * 120.0
          + inZone * uZoneBlend * 155.0;
        float nearFade = smoothstep(6.0, 18.0, d);
        float farFade = 1.0 - smoothstep(maxD * 0.45, maxD, d);
        float zoneDepthSoft = mix(
          1.0,
          clamp(1.0 - abs(d - uFocalDist) / 48.0, 0.04, 1.0) * (1.0 - smoothstep(8.0, 22.0, uFocalDist - d) * 0.96),
          inZone * uZoneBlend
        );
        // Step back cleanly in wide-sky view so minor floating words NEVER clutter the 8 realms & 24 titles!
        float wideClean = mix(1.0, 1.0 - uWideSkyBlend * 0.92, 1.0 - inZone * uZoneBlend);
        float zoneKeep = mix(1.0, inZone, uZoneBlend);
        float dim = mix(1.0, 0.03, uFocusBlend) * zoneKeep * zoneDepthSoft * riseEnv * wideClean;
        float baseOp = isKana > 0.5 ? 0.42 : isRising > 0.5 ? 0.78 : mix(0.68, 0.88, max(isSpecial, inZone * uZoneBlend));
        vAlpha = nearFade * farFade * dim * baseOp;

        float szClamp = isRising > 0.5 ? min(1.0, (d * 0.048) / max(0.01, aMeta.y)) : 1.0;
        // whole on the glass or not there: a word that the left edge would cut fades out
        float leftEnd = projectionMatrix[0][0] * (mvCenter.x - aMeta.x * szClamp * 0.5) / d;
        mvCenter.x += position.x * aMeta.x * szClamp;
        mvCenter.y += position.y * aMeta.y * szClamp;
        vec4 clip = projectionMatrix * mvCenter;
        float ndcX = clip.x / max(0.001, clip.w);
        float ndcY = clip.y / max(0.001, clip.w);
        float edgeF = (1.0 - smoothstep(0.74, 0.94, ndcY)) * (1.0 - smoothstep(0.78, 0.94, ndcX)) * smoothstep(-1.0, -0.94, leftEnd);
        vAlpha *= mix(edgeF, 1.0, inZone * uZoneBlend) * aShow;
        gl_Position = clip;
      }
    `,fragmentShader:`
      uniform sampler2D uAtlas;
      uniform float uGoldGlow;
      varying vec2  vUv;
      varying float vKind;
      varying float vAlpha;

      void main() {
        vec4 tex = texture2D(uAtlas, vUv);
        if (tex.a < 0.02 || vAlpha < 0.01) discard;
        vec3 everydayCol = vec3(0.84, 0.85, 0.88);
        vec3 goldCol     = vec3(0.94, 0.81, 0.54) * (0.92 + 0.10 * uGoldGlow);
        vec3 kanaCol     = vec3(0.56, 0.69, 0.84);
        vec3 gramCol     = vec3(0.46, 0.78, 0.72);
        vec3 col = vKind > 2.5 ? gramCol : (vKind > 1.5 ? kanaCol : (vKind > 0.5 ? goldCol : everydayCol));
        gl_FragColor = vec4(col, tex.a * vAlpha);
      }
    `})}function lu(e){return new zi({transparent:!0,depthWrite:!1,side:2,uniforms:{uAtlas:{value:e},uTime:{value:0},uOpacity:{value:.62},uFocusBlend:{value:0},uActiveZone:{value:-1},uZoneBlend:{value:0},uWideSkyBlend:{value:0},uSkyReveal:{value:.35},uHoverConst:{value:-1}},vertexShader:`
      attribute vec4  aUvRect;
      attribute vec3  aWorldPos;
      attribute vec3  aColor;
      attribute float aSize;
      attribute float aConstIdx;
      attribute float aWeight;   // 1.0 = one of 24 major anchors (top 3 per realm), 0..0.6 = secondary

      uniform float uTime;
      uniform float uFocusBlend;
      uniform float uActiveZone;
      uniform float uZoneBlend;
      uniform float uWideSkyBlend;
      uniform float uSkyReveal;
      uniform float uHoverConst;

      varying vec2  vUv;
      varying vec4  vUvRect;
      varying vec2  vLocalUv;
      varying vec3  vColor;
      varying float vFade;
      varying float vIsMajor;
      varying float vIsHover;

      void main() {
        vUv = aUvRect.xy + uv * aUvRect.zw;
        vUvRect = aUvRect;
        vLocalUv = uv;
        vColor = aColor;
        float isMajor = step(0.85, aWeight);
        float isHov = 1.0 - step(0.5, abs(aConstIdx - uHoverConst));
        float isActive = 1.0 - step(0.5, abs(aConstIdx - uActiveZone));
        vIsMajor = isMajor;
        vIsHover = isHov * (1.0 - uZoneBlend);

        vec3 wp = aWorldPos;
        wp.y += sin(uTime * 0.14 + aConstIdx * 0.7) * 0.65;

        vec4 mv = modelViewMatrix * vec4(wp, 1.0);
        float d = -mv.z;
        if (d < 18.0) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          return;
        }
        float nearFade = smoothstep(30.0, 88.0, d);
        float farKeep  = (isMajor > 0.5 || isHov > 0.5)
          ? (1.0 - smoothstep(1350.0, 2000.0, d))
          : (1.0 - smoothstep(340.0, 680.0, d));
        float majorVis = mix(0.22 + aWeight * 0.24, 0.92, max(isMajor, isHov));
        float skyVis   = mix(0.12, 1.0, max(uSkyReveal, uWideSkyBlend));
        // Inside a Fractal Galaxy, fade spirit down to an ultra-quiet architectural shadow behind the whole spiral!
        float zoneVis = mix(1.0 - uZoneBlend, mix(0.0, 0.16, isActive), uZoneBlend);
        vFade = nearFade * farKeep * zoneVis * (1.0 - uFocusBlend) * majorVis * skyVis;

        float targetAng = (isMajor > 0.5 || isHov > 0.5)
          ? mix(0.052, 0.072, uWideSkyBlend)
          : mix(0.032, 0.030, uWideSkyBlend);
        float worldSz = max(aSize * 0.58, d * targetAng);
        worldSz = min(worldSz, d * 0.135);
        worldSz *= mix(1.0, 2.15, isActive * uZoneBlend);

        mv.xy += position.xy * worldSz;
        gl_Position = projectionMatrix * mv;
      }
    `,fragmentShader:`
      uniform sampler2D uAtlas;
      uniform float uOpacity;
      uniform float uWideSkyBlend;
      varying vec2  vUv;
      varying vec4  vUvRect;
      varying vec2  vLocalUv;
      varying vec3  vColor;
      varying float vFade;
      varying float vIsMajor;
      varying float vIsHover;

      float sA(vec2 o) {
        vec2 c = clamp(vUv + o * vUvRect.zw, vUvRect.xy + vUvRect.zw * 0.05, vUvRect.xy + vUvRect.zw * 0.95);
        return texture2D(uAtlas, c).a;
      }

      void main() {
        if (vFade < 0.01) discard;
        float edgeM = smoothstep(0.02, 0.11, vLocalUv.x) * smoothstep(0.98, 0.89, vLocalUv.x)
                    * smoothstep(0.02, 0.11, vLocalUv.y) * smoothstep(0.98, 0.89, vLocalUv.y);
        if (edgeM < 0.01) discard;

        float coreA = texture2D(uAtlas, vUv).a * edgeM;
        float bevelA = clamp(coreA - sA(vec2(0.014, -0.014)) * edgeM, 0.0, 1.0);
        if (coreA < 0.02) discard;

        vec3 mistSilver = vec3(0.62, 0.74, 0.88);
        vec3 kinpaku    = vec3(0.96, 0.82, 0.48);

        // V12 GOSSAMER INK-IN-STARLIGHT SPIRITS (barely-there whisper at rest ~0.11; awakens to ~0.58 gold on hover!)
        float grad = clamp(1.02 - (vLocalUv.x * 0.28 + (1.0 - vLocalUv.y) * 0.36), 0.36, 1.0);
        vec3 glyphCol = mix(vColor, mistSilver, 0.52) * grad + kinpaku * bevelA * (0.34 + vIsHover * 0.65);
        glyphCol = mix(glyphCol, kinpaku, vIsHover * 0.52);

        float majorAlpha = mix(0.10, 0.12, uWideSkyBlend);
        float minorAlpha = mix(0.07, 0.03, uWideSkyBlend);
        float baseAlpha = mix(minorAlpha, majorAlpha, vIsMajor);
        float outA = coreA * mix(baseAlpha, 0.58, vIsHover) * uOpacity * vFade;
        if (outA < 0.005) discard;
        gl_FragColor = vec4(glyphCol, clamp(outA, 0.0, 0.60));
      }
    `})}function uu(){return new zi({transparent:!0,depthWrite:!1,blending:2,uniforms:{uTime:{value:0},uProgress:{value:0},uOpacity:{value:0}},vertexShader:`
      attribute float aT;
      varying float vT;
      void main() {
        vT = aT;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,fragmentShader:`
      uniform float uTime;
      uniform float uProgress;
      uniform float uOpacity;
      varying float vT;
      void main() {
        float head = 1.0 - smoothstep(uProgress - 0.10, uProgress + 0.02, vT);
        float pulse = exp(-pow(fract(vT - uTime * 0.45) - 0.5, 2.0) * 32.0);
        float endFade = smoothstep(0.0, 0.05, vT) * (1.0 - smoothstep(0.95, 1.0, vT));
        vec3 vermilion = vec3(0.84, 0.32, 0.22);
        vec3 gold = vec3(0.96, 0.82, 0.48);
        vec3 col = mix(vermilion, gold, smoothstep(0.15, 0.75, vT)) * (0.90 + 0.52 * pulse);
        float a = head * endFade * (0.50 + 0.50 * pulse) * uOpacity;
        if (a < 0.01) discard;
        gl_FragColor = vec4(col, a);
      }
    `})}function du(){return new zi({transparent:!0,depthWrite:!1,blending:2,uniforms:{uTime:{value:0},uProgress:{value:0},uOpacity:{value:0}},vertexShader:`
      attribute float aT;
      varying float vT;
      void main() {
        vT = aT;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,fragmentShader:`
      uniform float uTime;
      uniform float uProgress;
      uniform float uOpacity;
      varying float vT;
      void main() {
        float trail = (1.0 - smoothstep(uProgress - 0.04, uProgress + 0.02, vT))
                    * smoothstep(uProgress - 0.52, uProgress - 0.08, vT);
        float tip = exp(-pow((vT - uProgress) * 28.0, 2.0));
        vec3 kinpaku = vec3(0.96, 0.84, 0.56);
        vec3 shuTip  = vec3(0.96, 0.46, 0.32);
        vec3 col = mix(kinpaku, shuTip, tip * 0.65) * (0.92 + 0.65 * tip);
        float a = (trail * 0.58 + tip * 0.95) * uOpacity;
        if (a < 0.01) discard;
        gl_FragColor = vec4(col, a);
      }
    `})}var fu=`"Shippori Mincho B1", "Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", Georgia, serif`,pu=`"Yuji Syuku", "Shippori Mincho B1", "Hiragino Mincho ProN", serif`;function mu(e){let t=Math.ceil(e.length/48),n=4032,r=Math.min(4096,Math.ceil(t*84/64)*64),o=document.createElement(`canvas`);o.width=n,o.height=r;let s=o.getContext(`2d`);s.clearRect(0,0,n,r),s.textAlign=`center`,s.textBaseline=`middle`,s.fillStyle=`#ffffff`,s.font=`500 62px ${fu}`;let c=new Float32Array(e.length*4);for(let t=0;t<e.length;t++){let i=e[t][0],a=t%48,o=Math.floor(t/48),l=a*84,u=o*84;s.fillText(i,l+42,u+43.68),c[t*4+0]=l/n,c[t*4+1]=1-(u+84)/r,c[t*4+2]=84/n,c[t*4+3]=84/r}let l=new ci(o);return l.flipY=!0,l.minFilter=a,l.magFilter=i,l.generateMipmaps=!0,l.anisotropy=8,l.needsUpdate=!0,{texture:l,uvRects:c}}function hu(e){let t=Math.min(e.length,2675),n=Math.ceil(t/25),r=4050,o=Math.min(4096,Math.ceil(n*38/64)*64),s=document.createElement(`canvas`);s.width=r,s.height=o;let c=s.getContext(`2d`);c.clearRect(0,0,r,o),c.textAlign=`center`,c.textBaseline=`middle`,c.fillStyle=`#ffffff`;let l=new Float32Array(t*4);for(let n=0;n<t;n++){let t=e[n].text,i=n%25,a=Math.floor(n/25),s=i*162,u=a*38;c.font=`400 ${t.length<=2?25:t.length<=4?21:t.length<=7?16:14}px ${fu}`,c.fillText(t,s+81,u+38*.54,152),l[n*4+0]=s/r,l[n*4+1]=1-(u+38)/o,l[n*4+2]=162/r,l[n*4+3]=38/o}let u=new ci(s);return u.flipY=!0,u.minFilter=a,u.magFilter=i,u.generateMipmaps=!0,u.anisotropy=4,u.needsUpdate=!0,{texture:u,uvRects:l,count:t,aspect:162/38}}function gu(e){let t=Math.ceil(e.length/14),n=2688,r=t*192,o=document.createElement(`canvas`);o.width=n,o.height=r;let s=o.getContext(`2d`);s.clearRect(0,0,n,r),s.textAlign=`center`,s.textBaseline=`middle`,s.font=`400 136px ${pu}`;let c=new Float32Array(e.length*4);for(let t=0;t<e.length;t++){let i=e[t].fig||e[t].key||``,a=t%14,o=Math.floor(t/14),l=a*192,u=o*192;s.fillStyle=`#ffffff`,s.fillText(i,l+96,u+101.76),c[t*4+0]=l/n,c[t*4+1]=1-(u+192)/r,c[t*4+2]=192/n,c[t*4+3]=192/r}let l=new ci(o);return l.flipY=!0,l.minFilter=a,l.magFilter=i,l.generateMipmaps=!0,l.anisotropy=8,l.needsUpdate=!0,{texture:l,uvRects:c}}function _u(e,t,n=172){let r=Math.min(window.devicePixelRatio||2,2);e.width=n*r,e.height=n*r,e.style.width=`${n}px`,e.style.height=`${n}px`;let i=e.getContext(`2d`);i.setTransform(r,0,0,r,0,0),i.clearRect(0,0,n,n),i.textAlign=`center`,i.textBaseline=`middle`,i.font=`500 ${Math.round(n*.75)}px ${fu}`,i.fillStyle=`#ece6d9`,i.fillText(t,n*.5,n*.53)}var vu=/[\u3400-\u9fff\uf900-\ufaff]/,yu=new Set([`ant`,`col`,`fam`,`thm`]);async function bu(e,t=null,n=void 0){if(!e)return t;try{let r=await fetch(e,n?{signal:n}:void 0);return r.ok?await r.json():t}catch{return t}}var xu=null,Su=null,Cu=null,wu=null,Tu=new Set;function Eu(){return Cu}function Du(){return wu}function Ou(){return Tu}function ku(e=`/data/strokes.json`){return Su?Promise.resolve(Su):(xu||=bu(e,{strokes:{},meta:{}}).then(e=>(Su={strokes:e?.strokes||{},meta:e?.meta||{}},Su)),xu)}function Au(){return Su}async function ju(e={},t=void 0){let n=!!(e.dataUrl&&e.starsUrl),[r,i,a,o,s,c]=await Promise.all([bu(e.starsUrl||`/data/sky-stars.json`,null,t),bu(e.dataUrl||`/data/sky.json`,null,t),bu(e.kanaUrl||`/data/sky-kana.json`,{words:[]},t),bu(e.radmaskUrl||`/data/sky-radmask.json`,{m:[],grid:24},t),bu(e.nearUrl||`/data/near.json`,{words:{},kanji:{}},t),bu(e.ijiDokunUrl||`/data/iji-dokun-in-the-sky.json`,{words:{}},t)]);if(!r||!i)throw Error(`Bunki corpus: required sky-stars.json or sky.json failed to load`);Cu=s||{words:{},kanji:{}},wu=c||{words:{}},Tu=new Set(Array.isArray(r.hide)?r.hide:[]);let l=[],u=null,d=[];if(n)l=i.sem||[],e.contextUrl&&(u=await bu(e.contextUrl,null,t));else{let[e,n,r,i]=await Promise.all([bu(`/data/sky-sem.json`,{sem:[]},t),bu(`/data/sky-context-orig.json`,{},t),bu(`/data/sky-context-prop.json`,{},t),bu(`/data/sky-context-sa.json`,{},t)]);l=e?.sem||[],d=[n,i,r].filter(Boolean)}let{realms:f=[],constellations:p=[],stars:m=[],wordsOf:h=[]}=r,{kanji:g=[],words:_=[],parts:v=[],sound:y=[]}=i,b=a?.words||[],x=o?.m||[],S=o?.grid||24,C=r.familyTitles?.rows||{},w=new Map;for(let e of p){let t=C[String(e.i)];t&&t.key===e.key&&w.set(e.i,t)}let T=r.sentSkip?.rows||{},E=new Map;for(let[e,t]of Object.entries(T)){let n=Number(e);Number.isInteger(n)&&Array.isArray(t)&&E.set(n,new Set(t))}let D=new Map;for(let e=0;e<_.length;e++){let t=_[e]?.[0];t&&!D.has(t)&&D.set(t,e)}let O=new Map;for(let e=0;e<g.length;e++){let t=g[e]?.[0];t&&!O.has(t)&&O.set(t,e)}let k=new Map;for(let e of l){if(!e||e.length<3)continue;let[t,n,r,i]=e,a=typeof t==`number`?t:D.get(t),o=typeof n==`number`?n:D.get(n);if(a==null||o==null||a===o)continue;let s=k.get(a);s||(s=[],k.set(a,s)),s.push({wi:o,rel:r,note:i||``,dir:`out`});let c=k.get(o);c||(c=[],k.set(o,c)),c.push({wi:a,rel:r,note:yu.has(r)?i||``:i?`← ${_[a]?.[0]||``}: ${i}`:``,dir:`in`})}let A=new Map,j=new Map,M=new Map,N=[];if(u){(u.articles||[]).forEach((e,t)=>{j.set(t,[t,...e])}),(u.sentences||[]).forEach((e,t)=>{A.set(t,[t,e[0],e[1],e[2]])});let e=u.wordSent||{},t=u.wordSentAt||{};for(let[n,r]of Object.entries(e)){let e=Number(n),i=E.get(e),a=t[n]||[],o=[];for(let e=0;e<r.length;e++){let t=r[e];if(i&&i.has(t))continue;let n=a[e]||[-1,0];if(o.push({sid:t,pos:n[0],len:n[1],rank:e}),o.length>=6)break}o.length&&M.set(e,o)}(u.grammar||[]).forEach((e,t)=>{N.push({idx:t,id:e[0],p:e[1],lv:e[2]||`N3`,mEn:e[3]||``,mJa:e[4]||``,form:e[5]||``,ex:e[6]||[],words:(e[7]||[]).map(e=>_[e]?.[0]).filter(Boolean)})})}else{let e=new Map;for(let t of d){for(let e of t.articles||[])j.set(e[0],e);for(let e of t.sentences||[])A.set(e[0],e);for(let n of t.links||[]){let[t,r,i,a,o=99]=n,s=D.get(t);if(s==null)continue;let c=E.get(s);if(c&&c.has(r))continue;let l=e.get(s);l||(l=[],e.set(s,l)),l.push({sid:r,pos:i,len:a,rank:o})}for(let e of t.grammar||[])N.push({idx:N.length,id:e[1],p:e[2],lv:e[3]||`N3`,mEn:e[4]||``,mJa:e[5]||``,form:e[6]||``,ex:e[7]||[],words:e[8]||[]})}for(let[t,n]of e.entries()){n.sort((e,t)=>e.rank-t.rank||e.sid-t.sid);let e=new Set,r=[];for(let t of n)if(!e.has(t.sid)&&(e.add(t.sid),r.push(t),r.length>=6))break;r.length&&M.set(t,r)}}let P=new Map;for(let e=0;e<y.length;e++){let t=y[e]?.[2]||[];for(let n of t){let t=P.get(n);t||(t=[],P.set(n,t)),t.includes(e)||t.push(e)}}let ee=Array.from({length:v.length},()=>[]);for(let e=0;e<g.length;e++){let t=g[e],n=t[5]||[];for(let t of n)ee[t]&&ee[t].push(e);let r=t[8];r>=0&&ee[r]&&!n.includes(r)&&ee[r].push(e);let i=t[6];i>=0&&ee[i]&&!n.includes(i)&&i!==r&&ee[i].push(e)}for(let e of ee)e.sort((e,t)=>(g[t]?.[9]||0)-(g[e]?.[9]||0));let te=new Map;for(let e=0;e<v.length;e++)v[e]?.[0]&&!te.has(v[e][0])&&te.set(v[e][0],e);for(let e of A.values()){if(typeof e[3]!=`string`||!/ (['’]\w|n't|[.,!?;:])/.test(e[3]))continue;let t=e[3].replace(/ (['’]\w|n['’]t|[.,!?;:])/g,`$1`).replace(/\bi\b/g,`I`).replace(/\b(?:(?:mon|tues|wednes|thurs|fri|satur|sun)days?|january|february|april|june|july|august|september|october|november|december|japan(?:ese)?|tokyo|kyoto|osaka|english|america)\b/g,e=>e[0].toUpperCase()+e.slice(1)).trim();e[3]=t.charAt(0).toUpperCase()+t.slice(1)}let ne=[],F=new Map;for(let[e,t]of A.entries()){let[,n,r,i]=t;if(!r||r.length<7||r.length>34)continue;let a=[],o=new Set;for(let e=0;e<r.length;e++){let t=r[e];if(!vu.test(t))continue;let n=O.get(t);n!=null&&(a.push({ki:n,ch:t,charIndex:e}),o.add(t))}if(o.size<3||a.length>9)continue;let s={sid:e,artId:n,jaText:r,enText:i||``,seq:a},c=ne.length;ne.push(s);for(let e of o){let t=O.get(e),n=F.get(t);n||(n=[],F.set(t,n)),n.length<10&&n.push(c)}if(ne.length>=1600)break}return ku(e.strokesUrl||`/data/strokes.json`),{realms:f,constellations:p,stars:m,wordsOf:h,readIn:r.readIn||null,staleReadings:Array.isArray(r.furiganaStale)?new Set(r.furiganaStale):null,kanjiRows:g,wordRows:_,parts:v,soundSeries:y,soundByKanji:P,kanaWords:b,radMasks:x,radGrid:S,familyTitles:w,sentSkipMap:E,wordByText:D,kanjiByChar:O,semByWord:k,sentences:A,articles:j,sentByWord:M,grammarList:N,partToKanji:ee,partIdxByChar:te,livingSentences:ne,livingByKanji:F,nearData:Cu,ijiDokunData:wu,hideWordSet:Tu}}var Mu=Math.PI*2,Nu=(e,t,n)=>e<t?t:e>n?n:e;function Pu(e){return((e+Math.PI)%Mu+Mu)%Mu-Math.PI}function Fu(){return!!(window.matchMedia&&window.matchMedia(`(prefers-reduced-motion: reduce)`).matches)}function Iu(e){return e.x=Nu(e.x,-540,540),e.y=Nu(e.y,1.55,520),e.z=Nu(e.z,-540,240),e}function Lu(e){if(e.y>=14.2)return!1;let t=e.x;return e.z>-44&&e.z<34?e.x=Nu(e.x,-2.65,2.65):e.z<=-44&&e.z>=-68?e.x=Nu(e.x,-22.5,22.5):e.z<-68&&e.z>-118&&(e.x=Nu(e.x,-8.2,8.2)),Math.abs(e.x-t)>1e-4}var Ru=new W,zu=26,Bu=13,Vu=.78,Hu=2.6,Uu=276,Wu=1.7,Gu=.82;function Ku(e){return .4+.28*Nu((e-2)/38,0,1)}function qu(e,t,n,{getHostRect:r=null,stageEl:i=null,getZoneConstraint:a=null,onZoneZoomOut:o=null,resolveWorldCollision:s=null,onStrollChange:c=null,getPinchAnchor:l=null,onPinchThrough:u=null,skyHome:d=null,isWorldOpen:f=null}={}){let p=new AbortController,m=p.signal,h=i||e,g={pivot:new W(0,2.25,-14),tPivot:new W(0,2.25,-14),yaw:0,tYaw:0,pitch:-.015,tPitch:-.015,dist:36,tDist:36,flight:null,strolling:!1,strollT:0,dragging:!1,shiftDrag:!1,activePointerId:null,lastX:0,lastY:0,movedDist:0,downX:0,downY:0,fingerWay:`look`,keys:new Set,pinchAnchor:null,pinchAnchorAt:0,pinchAnchorX:0,pinchAnchorY:0,pinchAnchorZone:null,pinchDir:0,pinchBack:0,pinchPush:0,pinchPushAt:0,pinchOut:0,pinchOutAt:0,pinchOutZone:null,pinchSpent:!1,pinchSpentDir:0,pinchSpentX:0,pinchSpentY:0,pinchSpentBack:0,lastPinchAt:0,comingDown:!1,upSince:0,swipeLanded:!1,landedOff:0,landedPaused:!1,swGap:16,landing:!1,landingLeft:0,riseFlip:!1,riseAsk:0,riseCap:!1,landSign:0,landSignAt:0,followRate:zu,easeUntil:0,slidTo:0,lastSwipeAt:0,townPinchAt:0,townPinchX:0,townPinchY:0,ambientDrift:!1,onInteract:null,lastInputAt:performance.now()},_=new W,v=new W,y=new W,b=new W,x=new W,S=new W,C=new U,w=new ro,T=new W,E=new W(0,2,22),D=new W,O=!1;function k(){g.lastInputAt=performance.now(),g.strolling&&te(!1),g.onInteract&&g.onInteract()}function A(){g.flight=null}function j(){let e=g.flight;e&&(g.tPivot.copy(e.endPivot),g.tYaw=e.startYaw+e.dYaw,g.tPitch=e.startPitch+e.dPitch,g.tDist=e.endDist,g.easeUntil=performance.now()+450),g.flight=null}function M(e=!1){g.pinchAnchor=null,g.pinchAnchorAt=0,g.pinchAnchorZone=null,g.pinchDir=0,g.pinchBack=0,g.pinchPush=0,g.pinchPushAt=0,g.pinchOut=0,g.pinchOutAt=0,g.pinchOutZone=null,g.comingDown=!1,g.landing=!1,g.slidTo=0,g.upSince=0,g.townPinchAt=0,e&&(g.pinchSpent=!1,g.pinchSpentBack=0,g.swipeLanded=!1)}function N(e,t){g.pinchSpent=!0,g.pinchSpentDir=e,g.pinchSpentX=t.clientX,g.pinchSpentY=t.clientY,g.pinchSpentBack=0}function P(e,t){let n=Math.max(16,e,g.slidTo),r=Math.min(120,t);r>n&&(g.tPivot.z+=(-75-g.tPivot.z)*(1-Math.exp(-(r-n)/40)),g.slidTo=r)}function ee(){g.tPivot.set(0,2.25,-14),g.tDist=36,g.tYaw+=Pu(0-g.tYaw),g.tPitch=-.015,g.comingDown=!1,g.swipeLanded=!0,g.landedOff=0,g.landedPaused=!1,g.landing=!0,g.landingLeft=1.5,g.slidTo=0,g.landSign=g.riseFlip?-1:1,g.landSignAt=performance.now()}function te(e){let t=!!e;g.strolling!==t&&(g.strolling=t,t&&(A(),M(),(g.pivot.y>28||g.pivot.z<-85||g.pivot.z>22)&&(g.tPivot.set(0,2.15,6),g.tDist=14,g.tYaw=0,g.tPitch=-.03),g.strollT=0),c&&c(t))}function ne(){M(!0),A(),g.strolling&&te(!1),F(),g.tPivot.copy(g.pivot),g.tYaw=g.yaw,g.tPitch=g.pitch,g.tDist=g.dist}function F(){g.keys.clear(),g.dragging=!1,g.activePointerId=null,e.classList.remove(`is-dragging`)}function re(e,t=26,{yaw:n=null,pitch:r=null,durationMs:i=960,lockMs:a=0,onArrive:o=null}={}){M(),g.riseFlip=!1,g.strolling&&te(!1);let s=g.pivot.clone(),c=Iu(e.clone()),l=s.distanceTo(c);g.yaw=Pu(g.yaw),g.tYaw=g.yaw;let u=Pu((n===null?g.yaw:Pu(n))-g.yaw),d=r===null?Nu(g.pitch,-.75,.75):Nu(r,-1.18,1.25),f=g.dist,p=Nu(t,6,1050);if(Fu()||i<=0){g.flight=null,g.pivot.copy(c),g.tPivot.copy(c),g.yaw=g.tYaw=g.yaw+u,g.pitch=g.tPitch=d,g.dist=g.tDist=p,oe(),o&&o();return}let m=c.y<32?Math.min(Math.max(f,p),76):Nu(Math.max(f,p)+Math.min(l*.12,62),p,1020),h=performance.now();g.flight={t0:h,lockUntil:a>0?h+a:0,dur:Nu(i+l*.78,520,1480),startPivot:s,endPivot:c,startYaw:g.yaw,dYaw:u,startPitch:g.pitch,dPitch:d-g.pitch,startDist:f,endDist:p,peakDist:m,onArrive:o}}function ie(e){if(!e)return;let t=Nu(e.x,-2.1,2.1),n=Nu(e.z,-90,20)-14;re(new W(t*.65,2.2,n),16.5,{yaw:Nu(t*-.08,-.25,.25),pitch:-.02,durationMs:780})}function ae(e=!1){if(g.flight||!a)return;let t=a();if(!t||!t.center)return;let n=t.maxDist??185,r=t.minDist??26,i=t.maxPan??110;e&&g.tDist>n+4&&o?o():(g.tDist=Nu(g.tDist,r,n),g.tPivot.x=Nu(g.tPivot.x,t.center.x-i,t.center.x+i),g.tPivot.y=Nu(g.tPivot.y,t.center.y-i*.75,t.center.y+i*.75),g.tPivot.z=Nu(g.tPivot.z,t.center.z-i*1.15,t.center.z+i*1.15))}function oe(){!g.flight&&g.pivot.y<14.5&&(Lu(g.tPivot),Lu(g.pivot),s&&(s(g.tPivot,.72,1.42),s(g.pivot,.72,1.42)));let e=Math.cos(g.pitch);if(x.set(Math.sin(g.yaw)*e*g.dist,Math.sin(g.pitch)*g.dist,Math.cos(g.yaw)*e*g.dist),t.position.copy(g.pivot).add(x),T.copy(t.position),!g.flight&&t.position.y<24){if(Lu(t.position),s){if(O&&E.distanceToSquared(t.position)<400){let e=E.distanceTo(t.position),n=Math.min(12,Math.max(1,Math.ceil(e/.45)));D.copy(E);for(let e=1;e<=n;e++)D.lerp(t.position,1/(n-e+1)),Lu(D),s(D,.98,1.48);t.position.copy(D)}else s(t.position,.98,1.48);if(t.position.distanceToSquared(T)>1e-4){let e=t.position.x-T.x,n=t.position.z-T.z;g.pivot.x+=e*.65,g.pivot.z+=n*.65,g.landing||(g.tPivot.x+=e*.65,g.tPivot.z+=n*.65),Lu(g.pivot),Lu(g.tPivot)}}}else s&&t.position.y<26?s(t.position,.98,1.48):t.position.y<1.48&&(t.position.y=1.48);E.copy(t.position),O=!0,t.lookAt(g.pivot),t.updateMatrixWorld(),t.getWorldDirection(_),v.crossVectors(_,t.up).normalize(),y.crossVectors(v,_).normalize(),b.set(_.x,0,_.z),b.lengthSq()>1e-5?b.normalize():b.set(0,0,-1)}function I(e,t){if(!(t<=e)&&!(a&&a())&&g.tPivot.y<252&&t>40){let n=t-e;g.tPivot.y=Math.min(276,g.tPivot.y+n*1.18),g.tPivot.z=g.tPivot.z+(-75-g.tPivot.z)*Nu(n*.008,0,.25),g.tPitch=Nu(g.tPitch+n*45e-5,-.35,.08)}}function L(e){if(!e||!e.closest)return!1;if(e.closest(`.search-drop, .tp-rotv, .fw-sent-box, .fw-g-ex-list`))return!0;let t=e.closest(`#fractal-stage`);return!(!t||t.classList.contains(`is-hidden`))}h.addEventListener(`wheel`,i=>{if(L(i.target))return;i.preventDefault();let s=i.ctrlKey||i.metaKey,c=!s&&i.deltaMode!==0,p=r?r():e.getBoundingClientRect(),m=i.deltaMode===1?24:i.deltaMode===2?p.height||window.innerHeight:1,h=Nu(i.deltaX*m,-95,95),b=Nu(i.deltaY*m,-95,95);if(g.flight&&performance.now()<g.flight.lockUntil&&!s&&Math.abs(h)+Math.abs(b)<48||f&&f())return;let x=performance.now();if(s||c){let e=x-g.lastPinchAt;g.lastPinchAt=x;let t=b<0?1:b>0?-1:0;if(g.pinchSpent){let n=Math.hypot(i.clientX-g.pinchSpentX,i.clientY-g.pinchSpentY)<14;if(e<260&&n){if(t===0||t===g.pinchSpentDir){g.pinchSpentBack=0;return}if(g.pinchSpentBack+=Math.abs(b),g.pinchSpentBack<4)return}g.pinchSpent=!1,g.pinchSpentBack=0}if(e<260&&g.pinchDir!==0&&t!==0&&t!==g.pinchDir){if(g.pinchBack+=Math.abs(b),g.pinchBack<4)return;g.pinchBack=0}else t!==0&&(g.pinchBack=0)}if(j(),k(),s||c){C.set((i.clientX-p.left)/Math.max(1,p.width)*2-1,-((i.clientY-p.top)/Math.max(1,p.height)*2-1)),w.setFromCamera(C,t),S.copy(w.ray.direction);let e=Nu(s?-b*.011*n.zoomSpeed:-Math.sign(b)*.16*n.zoomSpeed,-.34,.34),r=g.tDist,c=Nu(r*Math.exp(-e*.9),6,1050),f=r-c;g.riseFlip=!1,g.comingDown=!1,g.landing=!1,g.slidTo=0;let m=a?a():null,h=m?m.center:null,T=e>0?1:e<0?-1:0;if(!(g.pinchAnchorAt>0&&x-g.pinchAnchorAt<260&&Math.hypot(i.clientX-g.pinchAnchorX,i.clientY-g.pinchAnchorY)<14&&g.pinchAnchorZone===h&&(T===0||g.pinchDir===0||T===g.pinchDir))){let n=g.pinchAnchor,r=g.pinchAnchorZone;if(g.pinchAnchor=l?l(i.clientX,i.clientY,i.target):null,g.pinchAnchor&&g.pinchAnchor.point&&g.pinchAnchor.kind!==`town`&&e>0&&Math.abs(Pu(g.tYaw-g.yaw))<.002&&Math.abs(g.tPitch-g.pitch)<.002){Ru.copy(g.pinchAnchor.point).sub(t.position);let e=Ru.dot(_),n=Ru.dot(v),r=Ru.dot(y);Ru.copy(g.pinchAnchor.point).sub(g.tPivot).addScaledVector(_,g.tDist);let i=Ru.dot(_);if(e>1&&i>1){let t=Ru.dot(v)-n*i/e,a=Ru.dot(y)-r*i/e;g.tPivot.addScaledVector(v,t).addScaledVector(y,a)}}g.pinchAnchorX=i.clientX,g.pinchAnchorY=i.clientY,g.pinchAnchorZone=h,n&&g.pinchAnchor&&n.kind===g.pinchAnchor.kind&&n.id===g.pinchAnchor.id&&r===h&&x-g.pinchPushAt<3e3||(g.pinchPush=0)}g.pinchAnchorAt=x,T!==0&&(g.pinchDir=T),T<0&&(g.pinchPush=0),T<0&&(g.townPinchAt=0);let E=!!g.pinchAnchor&&g.pinchAnchor.kind===`town`;if(!m&&g.tPivot.y<252&&(e<0||!g.pinchAnchor)){let t=S.clone().sub(_);g.tDist=c,e<0?I(r,c):e>0&&g.tPivot.y<140&&_.y>.22?g.tPivot.addScaledVector(_,Math.max(2.4,r*.72)*e):(g.tPivot.addScaledVector(t,f*.62),c<=7.5&&e>0&&g.tPivot.addScaledVector(S,Math.max(1.8,r*.35)*e)),g.pinchPush=0,g.pinchOut=0}else{let n=e>0?g.pinchAnchor:null,a=c;m&&e>0&&(a=Math.max(a,Math.min(r,m.minDist??26))),n&&n.minDist&&e>0&&(a=Math.max(a,Math.min(r,n.minDist)));let s=0;if(m&&e<0){let e=m.maxDist??185;a>e&&(s=Math.log(a/e)/.9,a=Math.max(r,e))}let l=a/Math.max(1e-6,r);if(n&&n.arriveAtMin){a-n.minDist<1.5&&(a=n.minDist);let e=Nu((a-n.minDist)/Math.max(1e-6,r-n.minDist),0,1);g.tPivot.sub(n.point).multiplyScalar(e).add(n.point),a===n.minDist&&(g.landing=!0,g.landingLeft=1.5),n.pitch!=null&&(g.tPitch+=(n.pitch-g.tPitch)*(1-e),g.tYaw+=Pu((n.yaw||0)-g.tYaw)*(1-e)),g.townPinchAt=x,g.townPinchX=i.clientX,g.townPinchY=i.clientY}else if(n)g.tPivot.sub(n.point).multiplyScalar(l).add(n.point);else{let n=g.dist/Math.max(.05,S.dot(_));Ru.copy(t.position).addScaledVector(S,n),g.tPivot.sub(Ru).multiplyScalar(l).add(Ru),c<=7.5&&e>0&&g.tPivot.addScaledVector(S,Math.max(1.8,r*.35)*e)}if(g.tDist=a,e<0&&d&&!m&&a>420){let e=Nu((a-420)/520,0,1);g.tPivot.lerp(d,Math.min(1,e*e*.6+(a>=1040?.5:0)))}if(n&&!E&&e>0&&u&&a>=r-.001){if(g.pinchPush+=e,g.pinchPushAt=x,g.pinchPush>.42){M(),N(1,i),Iu(g.tPivot),u(n);return}}else e!==0&&(g.pinchPush=0);if(m&&e<0&&o){if((g.pinchOutZone!==h||x-g.pinchOutAt>3e3)&&(g.pinchOut=0),s>0&&(g.pinchOut+=s,g.pinchOutAt=x,g.pinchOutZone=h,g.pinchOut>.25)){M(),N(-1,i),Iu(g.tPivot),o();return}}else e>0&&(g.pinchOut=0)}Iu(g.tPivot),ae(e<0)}else if(i.shiftKey)g.landing=!1,g.tYaw-=h*.0036*n.orbitSpeed,g.tPitch=Nu(g.tPitch+b*.0036*n.orbitSpeed,-1.28,1.28);else{let e=a?a():null,t=Math.max(.038,g.tDist*.00145)*n.panSpeed,r=!e&&g.tPivot.y<252,i=r?(g.comingDown?Gu:Ku(g.tPivot.y))*n.panSpeed:Math.max(.058,g.tDist*.00165)*n.panSpeed,o=performance.now(),s=b,c=o-g.lastSwipeAt;if(!e&&g.tPivot.y<=Hu&&g.landSign!==0){if(Math.sign(s)===g.landSign&&Math.abs(s)>.6*Math.abs(h)&&o-g.landSignAt<700){g.landSignAt=o,g.lastSwipeAt=o;return}o-g.landSignAt>=700&&(g.landSign=0,g.riseFlip=!1,g.swipeLanded=!1,g.landedOff=0)}!e&&!g.riseFlip&&g.tPivot.y<=Hu&&g.landSign===0&&(c>250&&(g.riseAsk=0),s>0&&s>1.5*Math.abs(h)&&(g.riseAsk+=s,g.riseAsk>16&&(g.riseFlip=!0))),g.riseFlip?b=-s:!e&&s>0&&g.tPivot.y<=Hu&&(b=0),(c>250||g.tPivot.y<=Hu)&&(g.riseCap=!e&&g.tPivot.y<100);let l=h*t,u=-b*i,d=o-g.lastSwipeAt,f=g.swGap;if(d<200&&(g.swGap=Math.max(4,Math.min(d,g.swGap+1))),g.swipeLanded){if(o-g.lastSwipeAt<200&&(d>=50&&d>=3*f&&(g.landedPaused=!0),b>0?g.landedOff=Math.max(0,g.landedOff-b):(b<0||g.landedPaused)&&(g.landedOff+=Math.hypot(h,b)),g.landedOff<4)){g.lastSwipeAt=o;return}g.swipeLanded=!1,g.landedOff=0}g.landSign=0,g.landing=!1,g.lastSwipeAt=o,g.pinchAnchor=null,g.pinchAnchorAt=0,g.pinchDir=0,g.pinchPush=0,g.pinchOut=0;let p=g.tPivot.y;if(g.tPivot.addScaledVector(v,l*Vu),g.tPivot.addScaledVector(y,u*Vu),g.riseCap&&b<0&&g.tPivot.y>Uu&&(g.tPivot.y=Math.max(p,Uu)),b>0&&g.tPivot.y<1.55&&p>g.tPivot.y){let e=(1.55-g.tPivot.y)/(p-g.tPivot.y);g.tPivot.x+=y.x*b*i*Vu*e,g.tPivot.z+=y.z*b*i*Vu*e}if(r&&b<0&&g.tPivot.y>16){let e=36+Nu((g.tPivot.y-16)/245,0,1)*265;g.tDist<e&&(g.tDist=Math.min(e,g.tDist+Math.abs(b)*.15)),P(p,g.tPivot.y)}if(g.townPinchAt=0,b<0?(g.upSince+=-b,g.upSince>6&&(g.comingDown=!1)):b>0&&(g.upSince=0),b>0&&!e&&p>=100&&g.tPivot.y<252&&(g.comingDown=!0),g.comingDown&&b>0&&!e){let e=Math.min(p,120),t=e-g.tPivot.y;if(t>0){let n=Nu(t/Math.max(1e-6,e-2.25),0,1);g.tDist+=(36-g.tDist)*n,g.tPivot.z+=(-14-g.tPivot.z)*n,g.tPivot.x+=(0-g.tPivot.x)*n,g.slidTo=Math.min(g.slidTo,g.tPivot.y),g.tYaw+=Pu(0-g.tYaw)*n,g.tPitch+=(-.015-g.tPitch)*n}g.tPivot.y<=2.25&&ee()}Iu(g.tPivot),!e&&b>0&&p>Hu&&g.tPivot.y<=Hu&&g.landSign===0&&(g.landSign=Math.sign(s),g.landSignAt=o),Lu(g.tPivot),ae(!1)}},{passive:!1,signal:m});let R=!1,z=0,se=0,ce=0;h.addEventListener(`touchstart`,t=>{if(!L(t.target)&&t.touches.length>=2){t.preventDefault(),R=!0,g.dragging=!1,g.activePointerId=null,e.classList.remove(`is-dragging`),A(),k();let[n,r]=[t.touches[0],t.touches[1]];z=Math.hypot(r.clientX-n.clientX,r.clientY-n.clientY),se=(n.clientX+r.clientX)*.5,ce=(n.clientY+r.clientY)*.5}},{passive:!1,signal:m}),h.addEventListener(`touchmove`,i=>{if(!L(i.target)&&i.touches.length>=2){i.preventDefault(),R=!0,g.dragging=!1,k();let[a,o]=[i.touches[0],i.touches[1]],s=Math.hypot(o.clientX-a.clientX,o.clientY-a.clientY),c=(a.clientX+o.clientX)*.5,l=(a.clientY+o.clientY)*.5,u=r?r():e.getBoundingClientRect(),d=!1;if(z>8&&s>8){let e=s/z,r=g.tDist,i=Nu(r/e**(n.zoomSpeed*1.05),6,1050);d=i>r,C.set((c-u.left)/Math.max(1,u.width)*2-1,-((l-u.top)/Math.max(1,u.height)*2-1)),w.setFromCamera(C,t);let a=w.ray.direction.clone().sub(_);g.tDist=i,d?I(r,i):g.tPivot.addScaledVector(a,(r-i)*.55)}let f=Math.max(.055,g.tDist*.0018)*n.panSpeed,p=g.tPivot.y<245?Math.max(.2,f):f;g.tPivot.addScaledVector(v,-(c-se)*f),g.tPivot.addScaledVector(y,(l-ce)*p),Iu(g.tPivot),ae(d),z=s,se=c,ce=l}},{passive:!1,signal:m}),h.addEventListener(`touchend`,e=>{e.touches.length<2&&(R=!1)},{signal:m}),e.addEventListener(`pointerdown`,t=>{if(!(R||t.pointerType===`touch`&&!t.isPrimary)&&(t.button===0||t.button===2)){M(),(!g.flight||performance.now()>=g.flight.lockUntil)&&A(),g.dragging=!0,g.activePointerId=t.pointerId,g.shiftDrag=t.shiftKey||t.button===2,g.lastX=g.downX=t.clientX,g.lastY=g.downY=t.clientY,g.movedDist=0,g.fingerWay=t.pointerType===`touch`&&!g.shiftDrag?`asking`:`look`,e.classList.add(`is-dragging`);try{e.setPointerCapture(t.pointerId)}catch{}}},{signal:m}),e.addEventListener(`pointermove`,t=>{if(!g.dragging||R||t.pointerId!==g.activePointerId)return;let r=t.clientX-g.lastX,i=t.clientY-g.lastY;if(g.lastX=t.clientX,g.lastY=t.clientY,g.movedDist+=Math.hypot(r,i),g.flight&&performance.now()<g.flight.lockUntil){if(g.movedDist<18)return;A()}if(k(),g.fingerWay===`asking`){if(g.movedDist<8)return;g.fingerWay=Math.abs(t.clientY-g.downY)>1.3*Math.abs(t.clientX-g.downX)?`swipe`:`look`}if(g.fingerWay===`swipe`)e.dispatchEvent(new WheelEvent(`wheel`,{deltaY:-i*Wu,clientX:t.clientX,clientY:t.clientY,bubbles:!0,cancelable:!0}));else if(g.shiftDrag){let e=Math.max(.042,g.tDist*.00155)*n.panSpeed;g.tPivot.addScaledVector(v,-r*e),g.tPivot.addScaledVector(y,i*e),Iu(g.tPivot),ae(!1)}else{let e=-r*.0038*n.orbitSpeed,t=i*.0034*n.orbitSpeed;g.tYaw+=e,g.tPitch=Nu(g.tPitch+t,-1.28,1.28)}},{signal:m});let B=t=>{(g.activePointerId===null||t.pointerId===g.activePointerId)&&(g.dragging=!1,g.activePointerId=null,e.classList.remove(`is-dragging`))};e.addEventListener(`pointerup`,B,{signal:m}),e.addEventListener(`pointercancel`,B,{signal:m}),e.addEventListener(`contextmenu`,e=>e.preventDefault(),{signal:m}),window.addEventListener(`keydown`,e=>{if(document.activeElement?.tagName===`INPUT`||document.activeElement?.tagName===`TEXTAREA`)return;let t=e.key.toLowerCase();[`control`,`meta`,`shift`,`alt`].includes(t)||M(),[`w`,`a`,`s`,`d`,`q`,`e`,`arrowup`,`arrowdown`,`arrowleft`,`arrowright`].includes(t)&&(g.keys.add(t),k())},{signal:m}),window.addEventListener(`keyup`,e=>{g.keys.delete(e.key.toLowerCase()),(e.key===`Control`||e.key===`Meta`)&&(g.pinchSpent=!1,g.pinchSpentBack=0,g.pinchDir=0,g.pinchBack=0)},{signal:m}),window.addEventListener(`blur`,F,{signal:m});function le(e){let t=Math.min(e,.05);if(g.keys.size&&!g.flight){let e=g.pivot.y<14,r=(e?10.5:Math.max(18,g.dist*.72))*t*n.panSpeed,i=e?b:_;(g.keys.has(`w`)||g.keys.has(`arrowup`))&&g.tPivot.addScaledVector(i,r),(g.keys.has(`s`)||g.keys.has(`arrowdown`))&&g.tPivot.addScaledVector(i,-r),(g.keys.has(`d`)||g.keys.has(`arrowright`))&&g.tPivot.addScaledVector(v,r*(e?.6:1)),(g.keys.has(`a`)||g.keys.has(`arrowleft`))&&g.tPivot.addScaledVector(v,-r*(e?.6:1)),g.keys.has(`e`)&&g.tPivot.addScaledVector(y,r*(e?1.4:.7)),g.keys.has(`q`)&&g.tPivot.addScaledVector(y,-r*.7),Iu(g.tPivot),ae(!1)}if(g.flight){let e=g.flight,t=Nu((performance.now()-e.t0)/e.dur,0,1),n=t*t*t*(t*(t*6-15)+10);g.pivot.lerpVectors(e.startPivot,e.endPivot,n),g.tPivot.copy(g.pivot),g.yaw=g.tYaw=e.startYaw+e.dYaw*n,g.pitch=g.tPitch=e.startPitch+e.dPitch*n;let r=4*n*(1-n),i=e.startDist+(e.endDist-e.startDist)*n;if(g.dist=g.tDist=i+(e.peakDist-i)*r*.45,t>=1){let t=e.onArrive;g.flight=null,t&&t()}}else if(g.strolling){g.strollT+=t;let e=g.strollT;g.tPivot.z>-82?(g.tPivot.z-=t*2.45,g.tPivot.x=Math.sin(e*.35)*.55,g.tPivot.y=2.2+Math.max(0,(-g.tPivot.z-42)*.08),g.tYaw=Math.sin(e*.28)*.14,g.tPitch=-.025-Math.max(0,(-g.tPivot.z-55)*.004),g.tDist=15.5):(g.tPivot.y=Math.min(276,g.tPivot.y+t*24),g.tDist=Math.min(310,g.tDist+t*26),g.tPitch+=(.04-g.tPitch)*t*1.2,g.tPivot.y>=274&&te(!1));let n=1-Math.exp(-t*4.2);g.pivot.lerp(g.tPivot,n),g.yaw+=(g.tYaw-g.yaw)*n,g.pitch+=(g.tPitch-g.pitch)*n,g.dist+=(g.tDist-g.dist)*n}else{g.ambientDrift&&!g.dragging&&(g.tYaw+=t*.04);let e=g.landing||performance.now()<g.easeUntil?Bu:zu;g.followRate+=(e-g.followRate)*Math.min(1,t*18);let n=1-Math.exp(-t*g.followRate);if(g.pivot.lerp(g.tPivot,n),g.yaw+=(g.tYaw-g.yaw)*n,g.pitch+=(g.tPitch-g.pitch)*n,g.dist+=(g.tDist-g.dist)*n,g.landing){g.landingLeft-=t;let e=g.pivot.distanceToSquared(g.tPivot)<.0025&&Math.abs(g.dist-g.tDist)<.2&&Math.abs(Pu(g.tYaw-g.yaw))<.01&&Math.abs(g.tPitch-g.pitch)<.01;(g.landingLeft<=0||e)&&(g.landing=!1)}}oe()}function ue(){F(),A(),p.abort()}return oe(),{state:g,flyTo:re,walkToStreetPoint:ie,setStroll:te,cancelFlight:A,resetHand:M,spendPinch:N,clearHeldInputs:F,holdHere:ne,markInput:k,update:le,destroy:ue,wasClick:()=>g.movedDist<6}}var Ju=`http://www.w3.org/2000/svg`;function Yu(){return!!(window.matchMedia&&window.matchMedia(`(prefers-reduced-motion: reduce)`).matches)}function Xu({containerEl:e,ch:t,onProgress:n=null,onComplete:r=null}){let i=0,a=!1,o=!1,s=[],c=[],l=null,u=-1;function d(){i&&=(cancelAnimationFrame(i),0),o=!1}function f(){d(),l&&l.parentNode&&l.remove(),l=null,s=[],c=[]}function p(n){f(),l=document.createElementNS(Ju,`svg`),l.setAttribute(`viewBox`,`0 0 109 109`),l.setAttribute(`class`,`fw-stroke-svg`),l.setAttribute(`aria-label`,`Stroke order for ${t} (${n.length} strokes)`);let r=document.createElementNS(Ju,`g`);r.setAttribute(`class`,`fw-stroke-grid`);for(let[e,t,n,i]of[[54.5,4,54.5,105],[4,54.5,105,54.5]]){let a=document.createElementNS(Ju,`line`);a.setAttribute(`x1`,e),a.setAttribute(`y1`,t),a.setAttribute(`x2`,n),a.setAttribute(`y2`,i),r.appendChild(a)}l.appendChild(r);let i=document.createElementNS(Ju,`g`);i.setAttribute(`class`,`fw-stroke-guide`);for(let e of n){let t=document.createElementNS(Ju,`path`);t.setAttribute(`d`,e),i.appendChild(t)}l.appendChild(i);let a=document.createElementNS(Ju,`g`);a.setAttribute(`class`,`fw-stroke-ink`),s=n.map(e=>{let t=document.createElementNS(Ju,`path`);return t.setAttribute(`d`,e),a.appendChild(t),t}),l.appendChild(a);let o=document.createElementNS(Ju,`g`);return o.setAttribute(`class`,`fw-stroke-nums`),l.appendChild(o),e.appendChild(l),c=s.map((e,t)=>{let n=40;try{n=Math.max(8,e.getTotalLength())}catch{}e.style.strokeDasharray=`${n.toFixed(1)}`,e.style.strokeDashoffset=`${n.toFixed(1)}`;try{let n=e.getPointAtLength(0),r=document.createElementNS(Ju,`text`);r.setAttribute(`x`,(n.x+2.2).toFixed(1)),r.setAttribute(`y`,(n.y-1.6).toFixed(1)),r.textContent=String(t+1),r.setAttribute(`data-snum`,String(t)),o.appendChild(r)}catch{}return n}),{svg:l,numG:o}}async function m(){let e=Au()||await ku();if(a)return null;let n=e?.strokes?.[t];return!Array.isArray(n)||!n.length?null:n}async function h(){let t=await m();if(!t||a)return r?.(!1),!1;p(t),e.classList.add(`is-tracing`);let d=s.length;if(Yu())return s.forEach(e=>{e.style.strokeDashoffset=`0`,e.classList.add(`is-done`)}),l.classList.add(`show-nums`),n?.(d,d),r?.(!0),!0;let f=Math.max(130,Math.min(260,Math.round(2400/Math.max(4,d)))),h=f+Math.round(f*.24),g=performance.now();o=!0,u=0;function _(e){if(a||!o)return;let t=e-g,u=0;for(let e=0;e<d;e++){let n=t-e*h,r=s[e],i=c[e];if(n<=0)r.style.strokeDashoffset=`${i.toFixed(1)}`,r.classList.remove(`is-active`,`is-done`);else if(n<f){let t=1-(1-n/f)**2.2;r.style.strokeDashoffset=`${(i*(1-t)).toFixed(1)}`,r.classList.add(`is-active`),r.classList.remove(`is-done`),u=e+1}else r.style.strokeDashoffset=`0`,r.classList.remove(`is-active`),r.classList.add(`is-done`),u=e+1}n?.(u,d),t<d*h+220?i=requestAnimationFrame(_):(o=!1,l?.classList.add(`show-nums`),n?.(d,d),r?.(!0))}return i=requestAnimationFrame(_),!0}async function g(){let t=await m();if(t&&!a){l||(p(t),e.classList.add(`is-tracing`),u=-1),d(),u=(u+1)%t.length;for(let e=0;e<s.length;e++){let t=s[e];e<u?(t.style.strokeDashoffset=`0`,t.classList.remove(`is-active`),t.classList.add(`is-done`)):e===u?(t.style.strokeDashoffset=`0`,t.classList.add(`is-active`),t.classList.remove(`is-done`)):(t.style.strokeDashoffset=`${c[e].toFixed(1)}`,t.classList.remove(`is-active`,`is-done`))}l.classList.add(`show-nums`),n?.(u+1,s.length)}}function _(){f(),e.classList.remove(`is-tracing`)}function v(){a=!0,_()}return{play:h,step:g,stop:d,closeTrace:_,destroy:v}}var Zu=`http://www.w3.org/2000/svg`,Qu=`http://www.w3.org/1999/xhtml`,$u=109,ed=123,td={x:26.5,y:106.5,length:56},nd=4.8,rd=[-.08,-.4],id=[.3,.5],ad=3,od=.05,sd={ArrowRight:od,ArrowUp:od,ArrowLeft:-.05,ArrowDown:-.05,PageUp:.2,PageDown:-.2},cd={gate:[{skin:`timber`,from:0,to:4,hx:14,yaw:50},{skin:`timber`,from:4,to:8,hx:95,yaw:-54},{skin:`ivory`,from:8}],rain:[{skin:`patina`,from:0,to:4,hy:12,pitch:24,lift:12},{skin:`drops`,from:4,to:8,hy:12,pitch:16,lift:8},{skin:`ivory`,from:8}],thread:[{skin:`cord`,from:0,to:6,hx:12,yaw:26,dx:-6},{skin:`chalk`,from:6,hx:97,yaw:-10,dx:3}],cord:[{skin:`cord`,from:0,yaw:26,dx:-6}],stone:[{skin:`ivory`,from:0,yaw:34,pitch:12}]},ld=[1,.75,.5,.25].map((e,t)=>({name:`wall-${t+1}`,depth:nd*e})),ud={timber:[{name:`grain`}],patina:[{name:`fleck`}],cord:[{name:`strand`,nudge:[-.5,-.4]},{name:`ply`,nudge:[.5,.4]}]},dd=e=>[...ld,{name:`windows`,depth:nd/2,edge:!0},{name:`bevel`,depth:.5},{name:`face`},...ud[e]??[],{name:`glint`,nudge:[-.35,-.5]}],fd=/[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/gi,pd={M:2,L:2,H:1,V:1,C:6,S:4,Q:4,T:2,Z:0},md=4e3,hd=256,gd=e=>Number.isFinite(e)?Math.min(1,Math.max(0,e)):0,_d=e=>(String(e).match(fd)??[]).slice(0,2).map(Number);function vd(e){if(typeof e!=`string`||e.length>md||!/^\s*M[MLHVCSQTZ\d.,\s+e-]+$/i.test(e))return!1;let t=!1;for(let[n]of e.trim().matchAll(/[MLHVCSQTZ][^MLHVCSQTZ]*/gi)){if(n.length>hd)return!1;let e=n[0].toUpperCase(),r=n.slice(1),i=r.match(fd)??[],a=pd[e];if((a?!i.length||i.length%a:i.length)||!i.every(e=>Math.abs(e)<=218)||!/^\s*(?:#\s*(?:,\s*(?=#))?)*$/.test(r.replace(fd,`#`)))return!1;e!==`M`&&e!==`Z`&&(t=!0)}return t&&e.match(fd)?.length>2&&_d(e).every(e=>e>=0&&e<=$u)}function yd({ch:e,paths:t,radical:n,components:r}){let i=Array.isArray(t)?Array.from(t,_d):[],a=t=>e===t||(Array.isArray(r)?r[0]===t:r==null&&n===t),o=(e,t,n)=>i.length>=t&&i.slice(e,t).every(([e,t])=>n(e,t));return a(`門`)&&o(0,4,e=>e<46)&&o(4,8,e=>e>54)?{mode:`gate`,pieces:cd.gate}:a(`雨`)&&o(0,8,(t,n)=>e===`雨`||n<=54)?{mode:`rain`,pieces:cd.rain}:e===`糸`&&i.length>=6?{mode:`thread`,pieces:cd.cord}:a(`糸`)&&o(0,6,e=>e<47)&&o(4,6,(e,t)=>t>54)?{mode:`thread`,pieces:cd.thread}:{mode:`stone`,pieces:cd.stone}}function bd({yaw:e=0,pitch:t=0,hx:n=$u/2,hy:r=$u/2,dx:i=0,lift:a=0},o,[s,c]=rd){let l=e*o*Math.PI/180,u=t*o*Math.PI/180,d=Math.cos(l),f=Math.sin(l),p=Math.cos(u),m=Math.sin(u),h=(e,t,n)=>[e+s*n,t+c*n],[g,_]=h(d,-f*m,f*p),[v,y]=h(0,p,m),[b,x]=h(i*o,0,a*o);return{matrix:[g,_,v,y,n+b-g*n-v*r,r+x-_*n-y*r].map(e=>e+0),normal:h(-f,-d*m,d*p)}}var xd=(e,[t,n,r,i,a,o],s,c)=>e.setAttribute(`transform`,`matrix(${[t,n,r,i,a+s,o+c].map(e=>+e.toFixed(4)).join(` `)})`),Sd=e=>e<=6?4.2:e<=11?3.7:e<=20?3.3:2.9,Cd=new WeakMap;function wd(e,t){let{ch:n,paths:r,radical:i,components:a,say:o=e=>e}=t??{},s=e?.ownerDocument;if(!s?.createElementNS||!e.classList||typeof e.appendChild!=`function`||typeof n!=`string`||!/^\p{Script=Han}$/u.test(n)||typeof o!=`function`||!Array.isArray(r)||r.length<1||r.length>40)return null;let c=Array.from(r);if(!c.every(vd))return null;let l=(e,t,n,r)=>{let i=s.createElementNS(e,t);return n&&i.setAttribute(`class`,n),r?.appendChild(i),i},u=(e,t,n,r)=>{let i=l(Zu,`g`,t,e);for(let e of c.slice(n,r))l(Zu,`path`,``,i).setAttribute(`d`,e);return i},{mode:d,pieces:f}=yd({ch:n,paths:c,radical:i,components:a}),p=Sd(c.length),m=l(Qu,`div`,`ink-relief ink-relief--${d}`);m.style.setProperty(`--ink-relief-weight`,`${p}px`);for(let[e,t]of Object.entries({role:`slider`,tabindex:0,"aria-valuemin":0,"aria-valuemax":100,"aria-label":o(`${n}, carved in relief`,`${n}の浮き彫り`)}))m.setAttribute(e,t);l(Qu,`div`,`ink-relief__light`,m);let h=l(Zu,`svg`,`ink-relief__art`,m);h.setAttribute(`viewBox`,`-7 -7 ${ed} ${ed}`),h.setAttribute(`aria-hidden`,`true`),h.setAttribute(`focusable`,`false`);let g=l(Zu,`g`,``,h),_=l(Zu,`g`,`ink-relief__rail`,h);for(let[e,t]of[[`lip`,td.y+.7],[`groove`,td.y]])l(Zu,`path`,`ink-relief__${e}`,_).setAttribute(`d`,`M${td.x} ${t}h${td.length}`);let v=l(Zu,`circle`,`ink-relief__bead`,_);v.setAttribute(`cx`,td.x),v.setAttribute(`cy`,td.y),v.setAttribute(`r`,2);let y=f.filter(e=>e.from<c.length).reverse().map(e=>{let t=u(g,`ink-relief__shadow`,e.from,e.to),n=l(Zu,`g`,`ink-relief__piece ink-relief__piece--${e.skin}`,h);return{piece:e,shadow:t,layers:dd(e.skin).map(t=>({...t,node:u(n,`ink-relief__${t.name}`,e.from,e.to)}))}}),b=y.find(({piece:e})=>e.skin===`cord`),x=b?.layers.find(({name:e})=>e===`face`)?.node,S=0,C=null,w=null,T=!1,E=null,D=!1;function O(e,t){try{let{a:n,b:r,c:i,d:a,e:o,f:s}=e.getScreenCTM().inverse(),c=n*t.clientX+i*t.clientY+o,l=r*t.clientX+a*t.clientY+s;return Number.isFinite(c)&&Number.isFinite(l)?{x:c,y:l}:null}catch{return null}}function k(e){if(!x||e.target?.parentNode!==x)return null;let t=O(x,e),n=O(h,e);if(!t||!n||n.y>=td.y-4)return null;if(!E)return{anchor:t,home:n,base:S,rate:1/td.length};let[r,i,a,o,s,c]=bd(b.piece,E.base).matrix,l={x:r*t.x+a*t.y+s,y:i*t.x+o*t.y+c},u=Math.hypot(n.x-l.x,n.y-l.y),d=u>.01?(S-E.base)/u:1/td.length;return{anchor:t,home:l,base:E.base,rate:d}}function A(e){let t=O(h,e);if(!t)return ee(e,!0);let{anchor:n,home:r,base:i,rate:a}=C.grip,o=t.x-$u/2,s=t.y-$u/2,c=Math.min(1,ed/2/Math.hypot(o,s)),l=$u/2+c*o,u=$u/2+c*s,d=Math.hypot(l-r.x,u-r.y);if(d<.01)return j(i);let f=gd(i+d*a),[p,m,g,_,v,y]=bd(b.piece,f).matrix;j(f,{base:i,x:l-(p*n.x+g*n.y+v),y:u-(m*n.x+_*n.y+y)})}function j(e,t=null){S=gd(e),t&&!E&&m.setAttribute(`data-gripped`,``),!t&&E&&m.removeAttribute(`data-gripped`),E=t;for(let{piece:e,shadow:n,layers:r}of y){let i=t&&e===b?.piece,a=t&&!i?t.base:S,o=i?t.x:0,s=i?t.y:0;xd(n,bd(e,a,id).matrix,o+nd*(id[0]-rd[0]),s+nd*(id[1]-rd[1]));let{matrix:c,normal:[l,u]}=bd(e,a);for(let{node:e,depth:t=0,edge:n,nudge:i=[0,0]}of r){let r=t+(n?p/2/Math.hypot(l,u):0);xd(e,c,o+i[0]-l*r,s+i[1]-u*r)}}v.setAttribute(`transform`,`translate(${+(td.length*S).toFixed(4)} 0)`),m.style.setProperty(`--ink-relief-t`,S);let n=Math.round(S*100);m.setAttribute(`aria-valuenow`,n),m.setAttribute(`aria-valuetext`,n===0?o(`Closed`,`閉じた状態`):n===100?o(`Fully open`,`開ききった状態`):o(`${n}% open`,`${n}％開いた状態`))}let M=()=>j(S>=.5?0:1),N=e=>e.stopPropagation(),P=e=>C!==null&&e.pointerId===C.id;function ee(e,t){if(!P(e))return;N(e);let{from:n,moved:r,before:i}=C;C=null,r&&(w=e.timeStamp??0),t&&j(n,i)}function te(){if(!C)return;let{id:e}=C;C=null,D=!0,m.hasPointerCapture?.(e)&&m.releasePointerCapture(e)}function ne(){if(T||!C&&!E)return!1;if(C){let{from:e,before:t}=C;te(),j(e,t)}else j(E.base);return!0}let F=e=>ee(e,!0),re={pointerdown(e){if(N(e),e.isPrimary===!1||e.button||C&&!P(e))return;w=null;let{width:t,height:n}=m.getBoundingClientRect(),r=k(e);D=!1,C={id:e.pointerId,x:e.clientX,y:e.clientY,from:S,before:E,grip:r,moved:!1,reach:Math.min(t,n)*td.length/ed};try{m.setPointerCapture(e.pointerId)}catch{}},pointermove(e){if(!P(e))return;if(e.pointerType===`mouse`&&e.buttons===0)return F(e);N(e);let t=e.clientX-C.x;if(!(!C.moved&&(C.grip?Math.hypot(t,e.clientY-C.y)<1:Math.abs(t)<ad))){if(C.moved=!0,C.grip)return A(e);j(C.from+t/C.reach)}},pointerup:e=>ee(e,!1),pointercancel:F,lostpointercapture:F,click(e){N(e);let t=w!==null&&!(e.timeStamp-w>300);w=null,D&&e.detail!==0?D=!1:t||M()},keydown(e){if(e.altKey||e.ctrlKey||e.metaKey)return;let{key:t}=e;if(t===`Escape`){if(!ne())return}else if(t in sd)j(S+sd[t]);else if(t===`Home`)j(0);else if(t===`End`)j(1);else if(t===` `||t===`Enter`)e.repeat||M();else return;t!==`Escape`&&te(),e.preventDefault(),N(e)},mousedown:N,touchstart:N};function ie(){if(!T){T=!0,C=null;for(let[e,t]of Object.entries(re))m.removeEventListener(e,t);m.remove(),Cd.get(e)===ie&&(e.classList.remove(`has-ink-relief`),Cd.delete(e))}}j(0);for(let[e,t]of Object.entries(re))m.addEventListener(e,t,{passive:t===N});return Cd.get(e)?.(),e.appendChild(m),e.classList.add(`has-ink-relief`),Cd.set(e,ie),{setProgress(e){T||(te(),j(e))},cancelGrip:ne,destroy:ie}}var Td=/[\p{Script=Han}々〆ヶ]/u,Ed=/[\p{Script=Katakana}ー]/u,Dd=/^\p{Script=Hiragana}/u,Od=/[0-9０-９]/,kd=/^[、。，．！？」』）〉》〕］｝】＞〜～…‥・：；／＋−×÷＝=)”"!?.,％%/+\-㎡㎞℃ーぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮ]/u,Ad=/[「『（〈《〔［｛【＜(“/]$/u,jd=/[、。，．！？!?…‥：；／]$/u,Md=/^[年月日時分秒回号人本件個円歳条位度階巻章話部点名社台枚冊匹頭羽杯軒週代種目期次世紀万億兆割倍％%]/u,Nd=RegExp(`^(?:${`この.その.あの.どの.こんな.そんな.あんな.どんな.ここ.そこ.あそこ.どこ.これ.それ.あれ.どれ.こちら.そちら.あちら.どちら.こう.そう.ああ.どう.わたし.わたしたち.あなた.かれ.かのじょ.みんな.みな.だれ.なに.なぜ.いつ.いつも.いくら.いくつ.もう.まだ.また.もし.とても.すぐ.すぐに.ずっと.もっと.やっと.きっと.ちょっと.たぶん.たくさん.ほとんど.ほんとう.まったく.すでに.やはり.やっぱり.ようやく.ますます.ゆっくり.はっきり.しっかり.なかなか.あまり.よく.よい.いい.すべて.それぞれ.さまざま.いろいろ.ひとつ.ふたり.ひとり.ひと.ふたつ.しかし.そして.また.ただ.ただし.だから.すると.それで.それでも.そのため.さらに.つまり.ところが.ところで.および.あるいは.または.なお.まず.いま.きょう.あした.きのう.こども.おかあさん.おとうさん.おじいさん.おばあさん.うち.もの.ところ.とき`.split(`.`).join(`|`)})$`,`u`),Pd=/^(?:ある|あり|あっ|あれ|なる|なり|なっ|なら|する|でき|できる|いる|い|おり|いた|いく|いっ|くる|みる|み|やる|やっ|もらう|もらっ|くれ|くれる|わかる|わかり|わから|かかる|かかっ|つくる|つくっ|いう|いわ|いい|いっ)$/u,Fd=/^(?:[おご御]|ほの|ひと)$/u,Id=/[\p{Script=Han}\p{Script=Hiragana}][いきぎしちびみりえけげせべめれね]$/u,Ld=/^(?:上|下[ろげが]|込|出[しすさせたるてま]|合|付[けいく]|続|始め|終[わえ]|切[っりるれ]|回[っしすりる]|直[しすさ]|過ぎ|落[ちとし]|抜|変わ|替わ|換え|違|離れ|遂げ|越[しさすえ]|育[ちっ]|倒|返|歩|遊|方|易[いく]|難[いく]|浮か|流[しさ]|払|描|渡[しさ]|当て|清め|減ら|残し|迷|舞|登|消[しさ]|止め|品)/u,Rd=new Map(Object.entries({かかりつけ:/^医/,はりきり:/^網/,いわし:/^[屋売]/,うなぎ:/^上/,ただ:/^中/,かすり:/^傷/,至る:/^所/,我が:/^[校国家]/,働き:/^アリ/,組み立て:/^方/,仕立て:/^方/,そこら:/^中/,さ:/^迷/,かまぼこ:/^形/,はんの:/^木/,振る:/^舞/,死に:/^方/,よじ:/^登/,もて:/^遊/})),zd=11,Bd=9,Vd=/^(?:と|ん|した|して|しょ|すか|すが|すね|によ|につ|にお|に対|つ|いう|から|まで|ので|のに|です|でし|ます|まし|ませ|たい|たく|たか|ない|なく|なか|でしょ|だっ|だろ|だけ|けれ|くらい|ぐらい|ながら|たち|さん|さま|ちゃん|くん|そう|よう|らし|みたい|など|しか|ほど|より|ても|でも|では|には|とは|にも|なら|たら|れば|られ|させ|さえ|せる|れる|った|って|しま|ござ|くだ|だ|は|たま|でな)/u;function Hd(e,t){let n=e.slice(-1),r=t[0];return kd.test(t)||Ad.test(e)||Fd.test(e)||n===`っ`?!1:n===`・`?!0:Dd.test(t)?t.length>1&&Dd.test(n)&&!Vd.test(t)&&(/[てでにはをがもと]$/u.test(e)||t.length>2&&e.length>1):e.length>1&&t.length>1&&!Od.test(n)&&!Od.test(r)&&!Md.test(t)&&(Td.test(n)||Td.test(r))}var Ud=/^(?:で[すしはもなきあ]|ま[すしせ]|だ|し|せ|さ|れ|ら|ん|い(?:る|た(?!だ)|て|ま)|つつ|ほど|より|しか|など|まで|から|[はがをにもへのとかねよるどくたばてっづすぞぬ]|な[らのどかくんさい])/u;function Wd(e,t){return/^[「『（〈《〔［｛【＜(]/u.test(t)?!0:/^(?:こと|もの|わけ|ところ|つもり|はず|とおり|ような|ように)/u.test(t)?/[うるたいな]$/u.test(e):e.length>3||!/^\p{Script=Hiragana}{2}/u.test(t)?!1:/[はがも]$/u.test(e)&&/^な[いかく]/u.test(t)||/ば$/u.test(e)&&/^なら/u.test(t)||/かも$/u.test(e)&&/^しれ/u.test(t)?!0:/[にはをがもとてで]$/u.test(e)&&!Ud.test(t)}function Gd(e,t){for(let n=1;n<=5&&n<=t;n++){let r=Rd.get(e.slice(t-n,t));if(r&&r.test(e.slice(t,t+2)))return!0}return!1}var Kd;function qd(e){if(Kd===void 0)try{Kd=new Intl.Segmenter(`ja`,{granularity:`word`})}catch{Kd=null}return Kd?[...Kd.segment(e)].map(e=>e.segment):e.split(/([\p{Script=Han}々〆ヶ]+\p{Script=Hiragana}*|[\p{Script=Katakana}ー]+\p{Script=Hiragana}*|[0-9０-９]+)/u).filter(Boolean)}function Jd(e){let t=[],n=0,r=``,i=``,a=String(e||``),o=[],s=()=>{if(i.length>zd)for(let e of o)t.some(t=>t[0]===e)||t.push([e,!1]);o=[]};for(let e of qd(a)){if(r){let c=r.slice(-1),l=e[0],u=a.slice(n),d;d=kd.test(e)||Ad.test(r)?!1:/\s/.test(c)||/^\s/.test(e)?/\s/.test(c):jd.test(r)?!(Od.test(l)&&/[0-9０-９][、／]$/u.test(i)):Dd.test(e)?/[」』）〉》〕］｝】)”"]/u.test(c)?!1:Nd.test(e)?Dd.test(c)&&c!==`っ`&&(r.length>1?!/[てで]い$/u.test(r):/[はがをにもとのへでやかてただなくり]/u.test(r))&&(e[0]!==`い`||/[はがをにもとのへ]$/u.test(r))&&!/^だから/.test(e):Pd.test(e)&&/(?:が|を|に|は|も|へ|と|から|まで)$/u.test(r)&&Dd.test(r):Od.test(c)?!(Od.test(l)||Md.test(e)||Td.test(l)||Ed.test(l)||/[A-Za-z]/.test(l)):c===`第`||c===`っ`||Fd.test(r)&&Td.test(l)?!1:/[」』）〉》〕］｝】)”"]/u.test(c)?!/^[間等氏内的]/u.test(l):Gd(a,n)||Td.test(l)&&(/[\p{Script=Han}々][きぎしじちびみりえけげせぜべめれ]$/u.test(i)||Id.test(i)&&Ld.test(u)||/[0-9０-９一二三四五六七八九十数何]か$/u.test(i)&&/^[所月国年条]/u.test(e))||/[てで]$/u.test(r)&&l===`居`||/間に$/u.test(i)&&l===`合`||/[一二三四五六七八九ひふみ]つ$/u.test(i)&&l===`目`?!1:Dd.test(c),d?(s(),t.push([n,!0]),i=``):i.length+e.length>Bd&&Hd(r,e)?t.push([n,!1]):i.length>2&&Wd(r,u)&&o.push(n)}i+=e,n+=e.length,r=e}return s(),t.sort((e,t)=>e[0]-t[0])}function Yd(e){let t=e.map(e=>e.t).join(``),n=new Map(Jd(t)),r=[[[]]],i=0,a=e=>{e?r.push([[]]):r[r.length-1].push([])};for(let t of e){i&&n.has(i)&&a(n.get(i));let e=``,o=()=>{e&&r.at(-1).at(-1).push(t.cut(e)),e=``};if(t.cut){for(let r=0;r<t.t.length;r++)r&&n.has(i+r)&&(o(),a(n.get(i+r))),e+=t.t[r];o()}else r.at(-1).at(-1).push(t.html);i+=t.t.length}let o=e=>e.replace(/^(\s*)([^]*?)(\s*)$/,(e,t,n,r)=>n?`${t}<span class="ja-ph">${n}</span>${r}`:t+r);return r.map(e=>e.filter(e=>e.length).map(e=>e.join(``))).filter(e=>e.length).map(e=>o(e.length>1?e.map(o).join(``):e[0])).join(``)}var Xd=(e,t)=>Yd([{t:String(e||``),cut:t}]),Zd=/[㐀-鿿豈-﫿]/,Qd={syn:{ja:`類義`,en:`synonym`},ant:{ja:`対義`,en:`opposite`},reg:{ja:`語感`,en:`register`},col:{ja:`共起`,en:`goes with`},fam:{ja:`同族`,en:`same family`},thm:{ja:`主題`,en:`same theme`}},$d={syn:0,ant:1,reg:2,fam:3,col:4,thm:5},ef=`出典：文化審議会国語分科会「異字同訓」の漢字の使い分け例（報告）（文化庁，平成26年2月21日）を加工して作成`;function tf(e){return String(e||``).split(/[;,]/)[0].trim()}function nf(e){let t=String(e||``).split(`。`).map(e=>e.trim()).filter(Boolean);return t.length?t.slice(0,2).join(`。`)+`。`:``}function rf(e){let t=String(e||``).trim(),n=t.match(/\(([^)]+)\)/);return n?n[1].trim():t.includes(`small っ`)?`small っ`:t.includes(`long or a short vowel`)?`long / short vowel`:t.includes(`an ん`)?`± ん`:t}function af({starRecords:e,wordRows:t,wordsOf:n,parts:r,wordByText:i,kanjiByChar:a,nearData:o=null,ijiDokunData:s=null,hideWordSet:c=null}){let l=o||Eu()||{words:{},kanji:{}},u=s||Du()||{words:{}},d=c||Ou()||new Set,f=l.words||{},p=l.kanji||{},m=u.words||{},h=new Map;for(let e=0;e<t.length;e++){let n=t[e]?.[0];n&&!h.has(n)&&h.set(n,e)}let g=e=>i?.get(e)??h.get(e)??null;function _(e,r=``,i=3){let o=a.get(e);if(o==null)return[];let s=n?.[o]||[],c=[];for(let n of s){if(d.has(n))continue;let a=t[n]?.[0];if(a&&a!==e&&a!==r&&!(a.startsWith(`～`)||a.startsWith(`~`)||a.endsWith(`～`)||a.endsWith(`~`))&&(c.includes(a)||c.push(a),c.length>=i))break}return c}function v(e,t){if(m[t])return{means:m[t].means||``,examples:nf(m[t].examples||``)};if(e?.others){for(let n of e.others)if((n.inTheSky||[]).includes(t)||n.written===t)return{means:n.means||``,examples:nf(n.examples||``)}}return null}let y=new Map;function b(e){if(y.has(e))return y.get(e);let n=t[e],r={hasOfficialIji:!1,selfOfficial:null,selfCompounds:[],sameNative:[],soundsSame:[],sameReading:[],confused:[],synonyms:[],similarSound:[]};if(!n)return r;let i=n[0],a=n[1]||``,o=f[i]||null,s=m[i]||null;if(!o&&!s)return y.set(e,r),r;let c=!!s,l=s?{reading:s.reading||a,means:s.means||``,examples:nf(s.examples||``),others:(s.others||[]).map(e=>({written:e.written||``,means:e.means||``,examples:nf(e.examples||``),inTheSky:e.inTheSky||[]})),footnotes:s.footnotes||[]}:null;if(!o){let t={...r,hasOfficialIji:c,selfOfficial:l};return y.set(e,t),t}let u=Array.from(i).filter(e=>Zd.test(e)),p=u.length===1?_(u[0],i,3):[],h=[],b=new Set([e]),x=[...o.sameNativeReadingOtherKanji||[]].sort((e,t)=>+!!t[4]-!!e[4]||(t[3]||0)-(e[3]||0));for(let e of x){let[n,r,i,,o]=e,l=g(n);if(l==null||d.has(l)||b.has(l))continue;b.add(l);let u=v(s,n);u?.means&&(c=!0);let f=Array.from(n).filter(e=>Zd.test(e)),p=o&&f.length===1?_(f[0],n,3):[];h.push({kind:`w`,id:l,text:n,reading:r||t[l]?.[1]||a,reason:r||a,sameWord:!!o,gloss:tf(i||t[l]?.[2]||``),officialMeans:u?.means||``,officialEx:u?.examples||``,compounds:p,note:u?.means||tf(i||t[l]?.[2]||``)})}let S=[];for(let e of o.soundsTheSame||[]){let[n,r,i]=e,o=g(n);if(o==null||d.has(o)||b.has(o))continue;b.add(o);let l=v(s,n);if(l?.means&&(c=!0),S.push({kind:`w`,id:o,text:n,reading:r||t[o]?.[1]||a,reason:r||a,sameWord:!1,gloss:tf(i||t[o]?.[2]||``),officialMeans:l?.means||``,officialEx:l?.examples||``,compounds:[],note:l?.means||tf(i||t[o]?.[2]||``)}),S.length>=6)break}let C=[...h,...S],w=[],T=new Set([e]);for(let e of o.oneSoundApart||[]){let[n,r,i,,a]=e,o=g(n);if(o==null||d.has(o)||T.has(o))continue;T.add(o);let s=rf(a);if(w.push({kind:`w`,id:o,text:n,reading:r||t[o]?.[1]||``,reason:s,fullReason:a||``,gloss:tf(i||t[o]?.[2]||``),note:tf(i||t[o]?.[2]||``)}),w.length>=6)break}let E=[],D=new Set([e]),O=[...o.meaningLinks||[]].sort((e,t)=>($d[e[1]]??9)-($d[t[1]]??9)||(e[3]===`from here`?0:1)-(t[3]===`from here`?0:1));for(let e of O){let[n,r,i,a]=e,o=g(n);if(o==null||d.has(o)||D.has(o))continue;D.add(o);let s=Qd[r]||{ja:r,en:``},c=tf(t[o]?.[2]||``);if(E.push({kind:`w`,id:o,text:n,reading:t[o]?.[1]||``,rel:r,isAnt:r===`ant`,reason:`${s.ja}${s.en?` · ${s.en}`:``}`,dir:a,gloss:c,note:i||c}),E.length>=6)break}let k={hasOfficialIji:c,selfOfficial:l,selfCompounds:p,sameNative:h,soundsSame:S,sameReading:C,confused:[],synonyms:E,similarSound:w};return y.set(e,k),k}let x=new Map;function S(t){if(x.has(t))return x.get(t);let n=e[t],i={hasOfficialIji:!1,selfOfficial:null,selfCompounds:[],sameKunReading:``,sharedLookalikePart:``,soundPartMeta:null,sameReading:[],confused:[],synonyms:[],similarSound:[]};if(!n)return i;let o=n.ch,s=p[o];if(!s)return x.set(t,i),i;let c=!1,l=null,u=``,d=_(o,o,3),f=[],h=new Set([t]);for(let t of s.sameKun||[]){let[n,r,i]=t,s=a.get(n);if(s==null||h.has(s))continue;h.add(s);let d=String(r||``).replace(/\./g,``);u||=d;let p=String(r||``).includes(`.`)?String(r).split(`.`)[1]:``,g=o+p,y=n+p,b=m[g]||null;b&&!l&&(c=!0,l={word:g,reading:b.reading||d,means:b.means||``,examples:nf(b.examples||``)});let x=v(b,y);x?.means&&(c=!0),f.push({kind:`k`,id:s,text:n,reading:d,reason:r||d,wordForm:y,gloss:tf(i||e[s]?.meaning||``),officialMeans:x?.means||``,officialEx:x?.examples||``,compounds:_(n,n,3),note:x?.means||tf(i||e[s]?.meaning||``)})}let g=[],y=s.differsInTheRadicalOnly||null,b=y?.sharedPart||``;if(y?.kanji?.length){let i=new Set([t]),o=n.radPart>=0&&r[n.radPart]?.[0]||``;for(let t of y.kanji){let[n,r,s,c]=t,l=a.get(n);if(l==null||i.has(l))continue;i.add(l);let u=s&&o?`部 ${s} vs ${o}`:s?`部 ${s}`:``;g.push({kind:`k`,id:l,text:n,reading:c||e[l]?.on?.[0]||``,reason:`共通「${b}」${u?` · ${u}`:``}`,radical:s||``,gloss:tf(r||e[l]?.meaning||``),note:`${u?`${u} · `:``}${tf(r||e[l]?.meaning||``)}`})}}let S=[],C=s.sameSoundPart||null,w=C?{part:C.part||``,reading:C.reading||``}:null;if(C?.kanji?.length){let n=new Set([t]);for(let t of C.kanji){let[r,i]=t,o=a.get(r);o==null||n.has(o)||(n.add(o),S.push({kind:`k`,id:o,text:r,reading:C.reading||e[o]?.on?.[0]||``,reason:`${C.part} · ${C.reading}`,gloss:tf(i||e[o]?.meaning||``),note:tf(i||e[o]?.meaning||``)}))}}let T={hasOfficialIji:c,selfOfficial:l,selfCompounds:d,sameKunReading:u,sharedLookalikePart:b,soundPartMeta:w,sameReading:f,confused:g,synonyms:[],similarSound:S};return x.set(t,T),T}return{getKanjiRelations:S,getWordRelations:b}}function of(e,t,{wordRows:n,sentByWord:r,sentences:i,starRecords:a,kanjiByChar:o,hideWordSet:s}){if(!Number.isInteger(e)||e<0||s?.has(e))return null;let c=n[e];if(!c?.[0]||!Array.isArray(c[4]))return null;let l=c[0],u=[],d=(e,t)=>Number.isInteger(e)&&e>=0&&a[e]?.ch===t;for(let e of l){let t=o.get(e);if(t!=null){if(!d(t,e)||!c[4].includes(t))return null;u.includes(t)||u.push(t)}}if(!u.length||!c[4].every(e=>u.includes(e)))return null;let f={wi:e,text:l,stars:u,sentence:null},p=r.get(e);if(!p?.length||!Number.isInteger(t))return f;let m=p[(t%p.length+p.length)%p.length],h=m&&i.get(m.sid);if(!h||h[0]!==m.sid||typeof h[2]!=`string`)return f;let g=h[2],_=m.pos;if(_===-1&&(_=g.indexOf(l),_<0||_!==g.lastIndexOf(l)))return f;let v=m.len||l.length;if(!Number.isInteger(_)||_<0||v!==l.length||g.slice(_,_+v)!==l)return f;let y=[],b=0;for(let e of g){let t=o.get(e);d(t,e)&&y.push({ki:t,ch:e,charIndex:b}),b+=e.length}let x=_+v;if(new Set(y.map(e=>e.ki)).size<2||!u.every(e=>y.some(t=>t.ki===e&&t.charIndex>=_&&t.charIndex<x)))return f;let S=y.findIndex(e=>e.charIndex>=_&&e.charIndex<x),C=y.findIndex(e=>e.charIndex>=x),w=C<0?y.length:C;if(S<0||w-S>10)return f;let T=Math.max(0,Math.min(S,y.length-10));return f.sentence={sid:m.sid,artId:h[1],jaText:g,enText:h[3]||``,seq:y.slice(T,T+10),focus:{wi:e,start:_,end:x,text:l}},f}var sf=new Set([`日本`,`天皇`]),cf=/^[ぁ-ゖァ-ヶー]+$/u,lf=/^\p{Script=Han}$/u;function uf(e,t){let{wordRows:n,readIn:r,staleReadings:i,hideWordSet:a,kanjiByChar:o,starRecords:s,wordsOf:c}=t;if(!Number.isInteger(e)||e<0||!r||!i||i.has(e)||a?.has(e)||!Object.hasOwn(r,e))return null;let l=n[e],u=r[e];if(!Array.isArray(l)||!Array.isArray(l[4])||!Array.isArray(u)||!Array.isArray(u[1]))return null;let[d,f]=l,[p,m]=u;if(typeof d!=`string`||typeof f!=`string`||!cf.test(f)||/[々〻]/u.test(d)||d===`何`||d===`阿礼`)return null;let h=new Set,g=[],_=0,v=``,y=0;for(let t of d){if(lf.test(t)){let n=o.get(t);if(!Number.isInteger(n)||n<0||s[n]?.ch!==t||!l[4].includes(n)||!c[n]?.includes(e))return null;if(h.add(n),p!==`word`){let e=m[_++];if(!Array.isArray(e)||e[0]!==t||typeof e[1]!=`string`||!e[1]||![`on`,`kun`].includes(e[2])||p!==`mixed`&&e[2]!==p||typeof e[3]!=`string`||!cf.test(e[3]))return null;g.push({ch:t,offset:y,at:v.length,kana:e[3]}),v+=e[3]}}else if(cf.test(t))v+=t;else return null;y+=t.length}if(!h.size||!l[4].every(e=>h.has(e)))return null;if(p===`word`){let e=m[0];return m.length!==1||!Array.isArray(e)||e[2]!==`whole`||e[3]!==f?null:{text:d,reading:f,parts:[]}}return![`on`,`kun`,`mixed`].includes(p)||_!==m.length||v!==f?null:{text:d,reading:f,parts:sf.has(d)?[]:g}}function df(e,t,n){let r=t?.source,i=r?.sentence;if(e?.kind!==`w`||t?.kind!==`k`||!i?.focus||e.id!==i.focus.wi||!Number.isInteger(e.sentIdx)||!Number.isInteger(r.at))return null;let a=of(e.id,e.sentIdx,n)?.sentence;if(!a||a.sid!==i.sid||a.artId!==i.artId||a.jaText!==i.jaText||a.focus.text!==i.focus.text||a.focus.start!==i.focus.start||a.focus.end!==i.focus.end)return null;let{start:o,end:s}=a.focus;if(r.at<o||r.at>=s||!a.seq.some(e=>e.charIndex===r.at&&e.ki===t.id&&e.ch===r.ch))return null;let c=uf(e.id,n);if(!c||c.reading!==r.reading||Array.from(c.text).filter(e=>lf.test(e)).length<2)return null;let l=r.at-o,u=c.parts.find(e=>e.offset===l&&e.ch===r.ch);return c.parts.length&&!u?null:{...c,offset:l,part:u,ch:r.ch}}var ff=/[㐀-鿿豈-﫿]/,pf=(e,t,n)=>e<t?t:e>n?n:e,mf={灬:`火`,氵:`水`,氺:`水`,忄:`心`,"⺗":`心`,扌:`手`,亻:`人`,刂:`刀`,犭:`犬`,礻:`示`,衤:`衣`,飠:`食`,艹:`艸`,辶:`辵`,罒:`网`,"⺮":`竹`,糹:`糸`,訁:`言`,釒:`金`,牜:`牛`};function $(e){return String(e||``).replace(/&/g,`&amp;`).replace(/</g,`&lt;`).replace(/>/g,`&gt;`)}function hf(e,t){return Array.from(e).map(e=>e===t?`<em class="fw-mark">${$(e)}</em>`:$(e)).join(``)}function gf(e,t=2){return(e||[]).slice(0,t).map(e=>{let t=e.indexOf(`.`);return t>0?`${$(e.slice(0,t))}<small class="fw-okuri">${$(e.slice(t+1))}</small>`:$(e)}).join(`・`)}function _f(e,t=2){return(e||[]).slice(0,t).map(e=>e.replace(/\./g,``)).join(`・`)}function vf({stageEl:e,nodesEl:t,svgEl:n,trailEl:r,data:i,callbacks:a,getHostSize:o=null}){let s=new AbortController,c=s.signal,l=a.say||(e=>e),u=()=>l(`en`,`ja`)===`ja`,d=e=>u()?``:String(e||``),f=e=>u()&&/[A-Za-z]{2,}/.test(String(e||``))?``:String(e||``),p=(e,t=``)=>{let n=l(e,t);return n?` title="${$(n).replace(/"/g,`&quot;`)}"`:``},m=()=>ee().w<=820,{starRecords:h,wordRows:g,wordsOf:_,parts:v,soundSeries:y,soundByKanji:b,partToKanji:x,radMasks:S,radGrid:C,semByWord:w,sentByWord:T,sentences:E,articles:D,grammarList:O,wordByText:k,kanjiByChar:A}=i,j=new Map;for(let e=0;e<g.length;e++){let t=g[e]?.[1];if(!t)continue;let n=j.get(t);n||(n=[],j.set(t,n)),n.push(e)}let M=new Map;for(let e=0;e<v.length;e++){let t=v[e][0];M.has(t)||M.set(t,e)}let N=af({starRecords:h,wordRows:g,wordsOf:_,parts:v,wordByText:k,kanjiByChar:A,nearData:i.nearData||null,ijiDokunData:i.ijiDokunData||null,hideWordSet:i.hideWordSet||null}),P={cur:null,trail:[],nodes:[],edges:[],svgRefs:[],activeStrokePlayer:null,activeInkRelief:null,activeTrace:null,yaw:0,pitch:0,tYaw:0,tPitch:0,hoverX:0,hoverY:0,dragging:!1,dragX:0,dragY:0,dragMoved:0,openAt:0,lastRenderSig:``,flow:!1};function ee(){return o?o():{w:window.innerWidth,h:window.innerHeight}}e.addEventListener(`pointerdown`,t=>{P.flow||t.target.closest(`button, a, [data-fw-click]`)||(P.dragging=!0,P.dragX=t.clientX,P.dragY=t.clientY,P.dragMoved=0,e.classList.add(`is-tilting`))},{signal:c}),window.addEventListener(`pointermove`,e=>{if(!P.cur)return;let{w:t,h:n}=ee();if(P.hoverX=(e.clientX/Math.max(1,t)-.5)*2,P.hoverY=(e.clientY/Math.max(1,n)-.5)*2,P.dragging){let t=e.clientX-P.dragX,n=e.clientY-P.dragY;P.dragX=e.clientX,P.dragY=e.clientY,P.dragMoved+=Math.hypot(t,n),P.tYaw=pf(P.tYaw+t*.0022,-.42,.42),P.tPitch=pf(P.tPitch-n*.002,-.26,.26)}},{signal:c}),window.addEventListener(`pointerup`,()=>{P.dragging&&(P.dragging=!1,e.classList.remove(`is-tilting`))},{signal:c}),e.addEventListener(`click`,n=>{P.cur&&(P.dragMoved>7?P.dragMoved=0:(n.target===e||n.target===t&&!P.flow)&&he())},{signal:c});function te(e,t){return e===`w`?g[t]?.[0]||`?`:e===`k`?h[t]?.ch||`?`:e===`p`?v[t]?.[0]||`?`:e===`g`&&O[t]?.p||`?`}function ne(){if(!P.cur||!P.trail.length){r.innerHTML=``,r.classList.add(`is-hidden`);return}let e=a.getOriginLabel?.()||l(`宙 Night sky`,`宙 夜空`),t={w:`詞`,k:`字`,p:`部`,g:`文`};r.innerHTML=[`<button type="button" class="ft-home" data-ft-close${p(`Back (Esc)`,`戻る（Esc）`)}><span class="ft-knot"></span>${$(e)}</button>`,...P.trail.map((e,n)=>`<span class="ft-sep"></span><button type="button" class="ft-step${n===P.trail.length-1?` is-current`:``}" data-ft-idx="${n}"><span class="ft-tag">${t[e.kind]||``}</span>${$(e.label)}</button>`)].join(``),r.classList.remove(`is-hidden`)}r.addEventListener(`click`,e=>{if(e.stopPropagation(),e.target.closest(`[data-ft-close]`)){he();return}let t=e.target.closest(`[data-ft-idx]`);if(!t)return;let n=Number(t.dataset.ftIdx),r=P.trail[n];if(r){let e=n<P.trail.length-1;P.trail.length=n+1,V(r.kind,r.id,{page:r.page||0,sentIdx:r.sentIdx||0,keepTrail:!0,earlierVisit:e})}},{signal:c});function F(){P.activeTrace=null,P.activeStrokePlayer&&=(P.activeStrokePlayer.destroy(),null),P.activeInkRelief&&=(P.activeInkRelief.destroy(),null),t.innerHTML=``,n.innerHTML=``,P.nodes=[],P.edges=[],P.svgRefs=[],P.lastRenderSig=``}let re=e=>d(e)?`<span class="fw-sw-gloss">${$(String(e).split(`,`)[0])}</span>`:``,ie=e=>{let t=d(e.meaning)||u()&&(_f(e.kun,1)||e.on[0])||``;return t?`<span class="fw-kin-m">${$(t)}</span>`:``};function ae(e,t){let n=e.filter(Boolean),r=t.filter(Boolean);return P.flow?`<div class="fw-centre-actions is-first">${n.join(``)}${r.length?`<button type="button" class="fw-pill-btn fw-rest-btn" data-fw-rest aria-expanded="false" aria-label="${l(`More`,`ほかの操作`)}">⋯</button>`:``}</div>
      ${r.length?`<div class="fw-centre-actions is-rest is-hidden">${r.join(``)}</div>`:``}`:`<div class="fw-centre-actions">${[...n,...r].join(``)}</div>`}t.addEventListener(`click`,e=>{let t=e.target.closest?.(`[data-fw-rest]`);if(!t)return;e.stopPropagation();let n=t.closest(`.fw-node`)?.querySelector(`.is-rest`);if(!n)return;let r=n.classList.toggle(`is-hidden`);t.setAttribute(`aria-expanded`,String(!r)),t.classList.toggle(`is-open`,!r)},{signal:c});function oe({key:e,bx:n,by:r,z:i=0,cls:a=``,html:o=``,role:s=`item`,onClick:c=null,delay:l=0}){let u=document.createElement(`div`);u.className=`fw-node ${a}`,u.style.setProperty(`--fw-delay`,`${l}ms`),u.innerHTML=o,c&&(u.setAttribute(`data-fw-click`,`1`),u.addEventListener(`click`,e=>{e.target.closest(`button`)||(e.stopPropagation(),c(e))})),t.appendChild(u);let d={key:e,el:u,bx:n,by:r,z:i,role:s,halfW:54,halfH:34,sx:0,sy:0};return P.nodes.push(d),d}function I(){for(let e of P.nodes){let t=e.el.getBoundingClientRect();t.width>0&&t.height>0&&(e.halfW=t.width*.5,e.halfH=t.height*.5)}}function L(e,t){let n=[],r=0;for(;r<e.length;){let i=!1;for(let a of[3,2])if(r+a<=e.length){let o=e.slice(r,r+a);if(o!==t&&ff.test(o)&&k.has(o)){let e=k.get(o);n.push({t:o,html:`<button type="button" class="fw-sent-word-btn" data-open-w="${e}">${$(o)}</button>`}),r+=a,i=!0;break}}i||(n.at(-1)?.cut?n.at(-1).t+=e[r]:n.push({t:e[r],cut:$}),r++)}return n}function R(e,t){let n=T.get(e);if(!n||!n.length)return``;let r=(t%n.length+n.length)%n.length,i=n[r],a=E.get(i.sid);if(!a)return``;let[,o,s,c]=a,d=g[e]?.[0]||``,p=i.pos>=0?i.pos:s.indexOf(d),m=i.len>0?i.len:d.length,h;if(p>=0&&p<s.length){let e=s.slice(p,p+m);h=Yd([...L(s.slice(0,p),d),{t:e,html:`<b class="fw-sent-hi">${$(e)}</b>`},...L(s.slice(p+m),d)])}else h=Yd(L(s,d));let _=o>=0?D.get(o):null,v=_?f(_[2])||f(_[1]):o===-2?l(`Tanaka Corpus`,`田中コーパス`):o===-3?l(`ja.wikinews`,`ウィキニュース`):l(`Bunki`,`文机`),y=!!(c&&String(c).trim());return`
      <div class="fw-sent-box">
        <div class="fw-sent-ja">${h}</div>
        ${y&&!u()?`<div class="fw-sent-en">${$(c)}</div>`:``}
        <div class="fw-sent-foot">
          <span class="fw-sent-src">${$(v)}</span>
          ${n.length>1?`<button type="button" class="fw-mini-btn" data-fw-next-sent>${l(`Sentence`,`例文`)} ${r+1} / ${n.length} →</button>`:``}
        </div>
      </div>
    `}function z(e,t){if(!t)return``;let n=b.get(e);if(Array.isArray(n)&&n.length){let t=y[n[0]],r=(t?.[2]||[]).filter(t=>t!==e).slice(0,5);if(r.length){let e=t[0]>=0&&v[t[0]]?.[0]||``;return`
          <div class="fw-sound-row">
            <span class="fw-sound-tag">音 ${$(t[1])}${e?` · ${$(e)}`:``}</span>
            ${r.map(e=>`<button type="button" class="fw-kin-chip" data-open-k="${e}" data-snd-seed="${n[0]}"${p(`${h[e]?.meaning||``} (${h[e]?.on?.[0]||``})`,h[e]?.on?.[0]||``)}>${$(h[e]?.ch||``)}</button>`).join(``)}
          </div>
        `}}if(t.on[0]&&t.parts.length){let n=t.on[0];for(let r of t.parts){if(r===t.radPart)continue;let i=(x[r]||[]).filter(t=>t!==e&&h[t]?.on?.includes(n)).slice(0,4);if(i.length)return`
            <div class="fw-sound-row">
              <span class="fw-sound-tag is-hint">${l(`Same part, same sound`,`共通部品・同じ音読み`)} ${$(n)}</span>
              ${i.map(e=>`<button type="button" class="fw-kin-chip" data-open-k="${e}" data-snd-seed="${r}"${p(h[e]?.meaning||``)}>${$(h[e]?.ch||``)}</button>`).join(``)}
            </div>
          `}}return``}let se=e=>String(e||``).replace(/\bvs\b/g,`と`).replace(/^small っ$/,`小さい「っ」`).replace(/^long \/ short vowel$/,`長音・短音`).split(` · `).filter(e=>!/[A-Za-z]{2,}/.test(e)).join(` · `);function ce({centreKey:e,selfText:t,mode:n,rels:r,by:i,z:a=10,delay:o=210}){if(!r)return;let s=[];if(n===`word`){let e=!!r.sameNative?.length,t=!e&&!!(r.selfOfficial?.means&&r.selfOfficial?.others?.length);if(e||t){let e=r.sameNative?.[0]?.reading||r.selfOfficial?.reading||``;s.push({cls:`is-same`,ja:`同訓・別漢字${e?`「${e}」`:``}`,en:`Same Reading · Other Kanji`,selfOfficial:r.selfOfficial,selfCompounds:r.selfCompounds||[],items:r.sameNative||[],refOthers:t&&r.selfOfficial?.others||[],maxShow:6})}if(r.soundsSame?.length){let e=r.soundsSame[0]?.reading||``;s.push({cls:`is-hom`,ja:`同音異義${e?`「${e}」`:``}`,en:`Sounds the Same`,items:r.soundsSame,maxShow:5})}r.similarSound?.length&&s.push({cls:`is-snd`,ja:`1音違い`,en:`One Sound Apart`,items:r.similarSound,showReasonPill:!0,maxShow:5}),r.synonyms?.length&&s.push({cls:`is-syn`,ja:`意味のつながり`,en:`Meaning Links`,items:r.synonyms,showReasonPill:!0,maxShow:5})}else if(r.sameReading?.length&&s.push({cls:`is-same`,ja:`同訓異字${r.sameKunReading?`「${r.sameKunReading}」`:``}`,en:`Same Native Reading`,selfOfficial:r.selfOfficial,selfCompounds:r.selfCompounds||[],items:r.sameReading,maxShow:6}),r.confused?.length&&s.push({cls:`is-conf`,ja:`部首だけ違う${r.sharedLookalikePart?` · 共通「${r.sharedLookalikePart}」`:``}`,en:`Look-Alikes · Radical Differs`,items:r.confused,maxShow:5}),r.similarSound?.length){let e=r.soundPartMeta,t=e?.part?` · ${e.part} ${e.reading}`:``;s.push({cls:`is-snd`,ja:`音符の仲間${t}`,en:`Same Sound Part`,items:r.similarSound,maxShow:5})}if(!s.length)return;let c=s.map(e=>{let n=``;if(e.selfOfficial?.means){let r=e.selfCompounds?.length?`<span class="fw-lex-comps">語例: ${$(e.selfCompounds.join(`・`))}</span>`:``;n=`
          <div class="fw-lex-self">
            <div class="fw-lex-self-top">
              <b>${$(e.selfOfficial.word||t)}</b>
              <span class="fw-lex-means">${Xd(e.selfOfficial.means,$)}</span>
            </div>
            ${r}
          </div>
        `}else e.cls===`is-same`&&e.selfCompounds?.length&&(n=`
          <div class="fw-lex-self">
            <div class="fw-lex-self-top">
              <b>${$(t)}</b>
              <span class="fw-lex-comps">語例: ${$(e.selfCompounds.join(`・`))}</span>
            </div>
          </div>
        `);let r=(e.items||[]).slice(0,e.maxShow||5).map(t=>{let n=t.sameWord?`<span class="fw-lex-pill is-sameword">同語・異字</span>`:t.isAnt?`<span class="fw-lex-pill is-ant">対義</span>`:e.showReasonPill&&t.reason?`<span class="fw-lex-pill">${$(u()?se(t.reason):t.reason)}</span>`:``,r=t.compounds?.length?`<span class="fw-lex-comps">${$(t.compounds.join(`・`))}</span>`:``,i=t.officialMeans||f(u()?se(String(t.note||``).split(` · `)[0]):t.note)||f(t.gloss),a=[t.text,t.reading,t.officialMeans||f(t.gloss),t.officialEx].filter(Boolean);return`
          <button type="button" class="fw-lex-item${t.sameWord?` is-sameword`:``}${t.isAnt?` is-ant`:``}" data-lex-kind="${t.kind}" data-lex-id="${t.id}" title="${$(a.join(` · `))}">
            <span class="fw-lex-glyph">${$(t.text)}</span>
            <span class="fw-lex-meta">
              <span class="fw-lex-top">
                <span class="fw-lex-rd">${$(t.reading)}</span>
                ${n}
              </span>
              ${i?/[\u3040-\u30ff]/.test(i)?`<span class="fw-lex-note is-ja">${Xd(i,$)}</span>`:`<span class="fw-lex-note">${$(i)}</span>`:``}
              ${r}
            </span>
          </button>
        `}).join(``),i=(e.refOthers||[]).slice(0,3).map(e=>`
        <div class="fw-lex-ref" title="${$(e.examples||``)}">
          <span class="fw-lex-glyph is-ref">${$(e.written)}</span>
          <span class="fw-lex-meta">
            <span class="fw-lex-note is-ja">${Xd(e.means,$)}</span>
          </span>
        </div>
      `).join(``);return`
        <section class="fw-lex-col ${e.cls}">
          <header class="fw-lex-hdr">
            <span class="fw-lex-ja">${$(e.ja)}</span>
            ${u()?``:`<span class="fw-lex-en">${$(e.en)}</span>`}
          </header>
          ${n}
          <div class="fw-lex-list">${r}${i}</div>
        </section>
      `}).join(``),l=r.hasOfficialIji?`<footer class="fw-lex-attr">${$(ef)}</footer>`:``,d=s.length===1&&(s[0].items?.length||0)>=3,p=oe({key:`lex:${e}`,bx:0,by:d?Math.min(i,268):i,z:a,role:`lex-shelf`,cls:`fw-lex-shelf cols-${s.length}${d?` is-wide-single`:``}`,delay:o,html:`<div class="fw-lex-grid">${c}</div>${l}`});p.el.querySelectorAll(`[data-lex-kind]`).forEach(e=>{e.addEventListener(`click`,t=>{t.stopPropagation();let n=e.dataset.lexKind,r=Number(e.dataset.lexId);n&&Number.isFinite(r)&&V(n,r)})}),P.edges.push({aKey:e,bKey:p.key,kind:`lex`,bow:0})}function B(e,t=0){let n=g[e];if(!n)return;let[r,o,s,c]=n,p=Array.from(r),m=[];for(let e of p)ff.test(e)&&!m.includes(e)&&m.push(e);let y=pf(m.length,0,4),b=new Set([e]),x=p.map(e=>{let t=A.get(e);return t==null?`<span class="fw-word-kana">${$(e)}</span>`:`<button type="button" class="fw-word-char" data-open-k="${t}">${$(e)}</button>`}).join(``),S=R(e,t),C=m.length?A.get(m[0]):null,w=m.length>0&&m.every(e=>a.isKanjiKnown?.(e)),T=a.getOriginLabel?.()||l(`Night sky`,`夜空`),E=!!a.canOpen?.({kind:`word`,word:r,reading:o}),D=!!a.isMounted,O=oe({key:`w:${e}`,bx:0,by:y===3?-14:S?-88:-58,z:18,role:`centre`,cls:`fw-centre-word`,delay:0,html:`
        <div class="fw-badge-row">
          <span class="fw-kind-tag">${l(`WORD`,`言葉`)}</span>
          ${c?`<span class="fw-jlpt-tag">N${c}</span>`:``}
          ${D&&w?`<span class="fw-jlpt-tag is-owned">${l(`In your study`,`学習中`)}</span>`:``}
        </div>
        <div class="fw-furi">${$(o)}</div>
        <div class="fw-big-word${p.length>=4?` is-long`:``}">${x}</div>
        ${d(s)?`<div class="fw-gloss">${$(s)}</div>`:``}
        ${S}
        ${ae([`<button type="button" class="fw-pill-btn" data-ear-own data-fw-speak="${$(r)}">${l(`♪ Listen`,`♪ 聞く`)}</button>`,m.length?`<button type="button" class="fw-pill-btn is-accent" data-follow-sky="${e}">${l(`✦ Follow into the sky`,`✦ 空へ追う`)}</button>`:``,E?`<button type="button" class="fw-pill-btn is-native" data-open-native>${l(`Open page ↗`,`開く ↗`)}</button>`:``],[C==null?``:`<button type="button" class="fw-pill-btn" data-fly-corridor="${C}">${l(`Its family`,`仲間を見る`)}</button>`,!D&&m.length?`<button type="button" class="fw-pill-btn${w?` is-known`:``}" data-fw-known>${w?l(`✓ Known`,`✓ 覚えた`):l(`Mark known`,`覚えた`)}</button>`:``,`<button type="button" class="fw-pill-btn" data-fw-exit>← ${$(T)}</button>`])}
      `});O.el.querySelectorAll(`[data-open-k]`).forEach(e=>{e.addEventListener(`click`,t=>{t.stopPropagation(),V(`k`,Number(e.dataset.openK))})}),O.el.querySelectorAll(`[data-open-w]`).forEach(e=>{e.addEventListener(`click`,t=>{t.stopPropagation(),V(`w`,Number(e.dataset.openW))})}),O.el.querySelector(`[data-fw-speak]`)?.addEventListener(`click`,t=>{t.stopPropagation();let n=uf(e,i);a.onSpeak?.(t,n?.text===r&&n.reading===o?{kind:`word`,word:r,text:o}:null)}),O.el.querySelector(`[data-follow-sky]`)?.addEventListener(`click`,n=>{n.stopPropagation(),P.cur?.kind===`w`&&P.cur.id===e&&n.currentTarget.isConnected&&a.onFollowToSky?.(e,t)}),O.el.querySelector(`[data-open-native]`)?.addEventListener(`click`,e=>{e.stopPropagation(),a.onOpenNative?.({kind:`word`,word:r,reading:o})}),O.el.querySelector(`[data-fw-known]`)?.addEventListener(`click`,e=>{e.stopPropagation();let t=a.onToggleKnownChars?.(m);e.currentTarget.classList.toggle(`is-known`,!!t),e.currentTarget.textContent=t?l(`✓ Known`,`✓ 覚えた`):l(`Mark known`,`覚えた`)}),O.el.querySelector(`[data-fw-next-sent]`)?.addEventListener(`click`,n=>{n.stopPropagation(),V(`w`,e,{sentIdx:t+1,keepTrail:!0})}),O.el.querySelector(`[data-fly-corridor]`)?.addEventListener(`click`,e=>{e.stopPropagation();let t=Number(e.currentTarget.dataset.flyCorridor);he(),a.onFlyToKanji?.(t)}),O.el.querySelector(`[data-fw-exit]`)?.addEventListener(`click`,e=>{e.stopPropagation(),he()});let k={1:[[-395,-66,`left`]],2:[[-415,-66,`left`],[415,-66,`right`]],3:[[-435,-16,`left`],[0,-288,`top`],[435,-16,`right`]],4:[[-430,-168,`left`],[-430,56,`left`],[430,-168,`right`],[430,56,`right`]]},j=[];if(m.slice(0,4).forEach((e,t)=>{let n=A.get(e),[r,i,o]=k[y][t],s=n==null?null:h[n],c=n==null?`x:${e}`:`k:${n}`,p=``;s&&s.parts.length&&(p=`<div class="fw-parts-row">${s.parts.slice(0,4).map(e=>{let t=v[e];if(!t)return``;let n=e===s.radPart,r=e===s.soundPart,i=n?` is-rad`:r?` is-snd`:``,a=n?`部`:r?`音${s.soundReading}`:``,o=r&&s.soundReading?l(`sound ${s.soundReading}`,``):d(t[2])||f(t[1]);return`<button type="button" class="fw-part-chip${i}" data-open-part="${e}"><b>${$(t[0])}</b>${o?`<span>${$(o)}</span>`:``}${a?`<em>${$(a)}</em>`:``}</button>`}).filter(Boolean).join(`<span class="fw-plus">+</span>`)}</div>`);let m=z(n,s),x=s?[$(s.on.slice(0,2).join(`・`)),gf(s.kun,1)].filter(Boolean).join(` / `):``,S=oe({key:c,bx:r,by:i,z:44,role:`hub`,cls:`fw-fork-hub is-side-${o}`,delay:70+t*65,onClick:n==null?null:()=>V(`k`,n),html:`
          <div class="fw-hub-glyph-wrap">
            <canvas class="fw-hub-canvas"></canvas>
          </div>
          <div class="fw-hub-body">
            ${u()?``:`<div class="fw-hub-mean">${$(s?.meaning||`kanji`)}</div>`}
            ${x?`<div class="fw-hub-rd">${x}</div>`:``}
            ${p}
            ${m}
          </div>
        `});if(_u(S.el.querySelector(`canvas`),e,y>=3?78:92),S.el.querySelectorAll(`[data-open-part]`).forEach(e=>{e.addEventListener(`click`,t=>{t.stopPropagation();let n=Number(e.dataset.openPart),r=v[n]?.[3];r!=null&&r>=0?V(`k`,r):V(`p`,n)})}),S.el.querySelectorAll(`[data-open-k]`).forEach(e=>{e.addEventListener(`mouseenter`,()=>a.onPhoneticPing?.(Number(e.dataset.sndSeed||0))),e.addEventListener(`click`,t=>{t.stopPropagation(),V(`k`,Number(e.dataset.openK))})}),j.push({node:S,ki:n,ch:e,side:o}),P.edges.push({aKey:O.key,bKey:c,kind:`cord`,bow:o===`top`?0:i<0?-14:14}),n!=null){let a=(_[n]||[]).filter(e=>!b.has(e)),s=y<=2?6:y===3?o===`top`?4:5:4,u=a.slice(0,s),d=[[-225,-186],[-268,-112],[-286,-36],[-284,40],[-262,114],[-222,182]],f=[[-250,-96],[-95,-124],[95,-124],[250,-96]],p=[[-248,-76],[-282,-18],[-278,38],[-234,92]];u.forEach((n,a)=>{b.add(n);let s=g[n];if(!s)return;let l,u;if(o===`top`)[l,u]=f[a]||[0,-120];else if(y===4){let[e,t]=p[a]||[-260,0];l=o===`right`?-e:e,u=t}else{let[e,t]=d[a]||[-280,0];l=o===`right`?-e:e,u=t}let m=`sw:${t}:${n}`;oe({key:m,bx:r+l,by:i+u,z:-34,role:`subword`,cls:`fw-subword is-align-${o===`top`?`center`:o}`,delay:160+t*40+a*30,onClick:()=>V(`w`,n),html:`
              <span class="fw-sw-furi">${$(s[1])}</span>
              <span class="fw-sw-text">${hf(s[0],e)}</span>
              ${re(s[2])}
            `}),P.edges.push({aKey:c,bKey:m,kind:`fam`,bow:u>0?12:-12})}),a.length>u.length&&oe({key:`more:${t}`,bx:o===`top`?r+335:r+(o===`right`?235:-235),by:o===`top`?i-64:i+(y===4?124:234),z:-30,role:`more`,cls:`fw-more-node`,delay:360,onClick:()=>V(`k`,n),html:`<span class="fw-more-pill">${l(`+ ${a.length-u.length} more words with ${$(e)} →`,`${$(e)} の言葉 あと${a.length-u.length} →`)}</span>`})}}),j.length>=2)for(let e=0;e<j.length;e++)for(let t=e+1;t<j.length;t++){let n=j[e],r=j[t];if(n.ki==null||r.ki==null)continue;let i=h[n.ki].radPart,a=h[r.ki].radPart;if(i<0||a<0)continue;let o=v[i]?.[0],s=v[a]?.[0];if(!o||!s||(mf[o]||o)!==(mf[s]||s))continue;let c=v[i]?.[2]||v[a]?.[2]||``;P.edges.push({aKey:n.node.key,bKey:r.node.key,kind:`bond`,bow:-145}),oe({key:`bond:${e}:${t}`,bx:0,by:-215,z:24,role:`bond`,cls:`fw-bond-badge`,delay:240,onClick:()=>V(`p`,i),html:l(`✦ Both carry <b>${$(o===s?o:`${o}·${s}`)}</b> ${c?`(${$(c)})`:``}`,`✦ どちらにも <b>${$(o===s?o:`${o}・${s}`)}</b>`)});break}let M=N.getWordRelations(e);ce({centreKey:O.key,selfText:r,mode:`word`,rels:M,by:S?286:262,z:10,delay:210})}function le(e,n=0){let r=h[e];if(!r)return;let o=r.words||[],s=m(),c=s?6:5,u=Math.max(1,Math.ceil(o.length/c)),p=(n%u+u)%u,_=o.slice(p*c,p*c+c),y=r.on.slice(0,3).join(`・`),b=gf(r.kun,2),S=[$(y),b].filter(Boolean).join(` / `),C=P.trail.at(-1),w=P.trail.at(-2),T=C?.id===e?df(w,C,i):null,E=(e,t,n)=>$(e.slice(0,t))+`<u class="fw-heard">${$(e.slice(t,t+n))}</u>`+$(e.slice(t+n)),D=(e,t)=>t?E(e,t.at,t.kana.length):$(e);function O(){if(!T)return``;let{text:e,reading:t,part:n,ch:r,offset:i}=T;return`<button type="button" data-fw-source aria-label="${$(l(`Back to the sentence with ${e}, ${t}. `,`「${e}（${t}）」の例文に戻る。`)+(n?l(`${r} reads ${n.kana} in this word.`,`この言葉では「${r}」は「${n.kana}」。`):l(`Whole word reading.`,`言葉全体の読み。`)))}">↶ <span lang="ja">${E(e,i,r.length)}　${D(t,n)}</span></button>`}function k(e){e.stopPropagation(),e.currentTarget.isConnected&&P.trail.at(-1)===C&&T&&P.trail.at(-2)===w&&df(w,C,i)&&(ge(),P.trail.at(-1)===w&&t.querySelector(`[data-follow-sky]`)?.focus({preventScroll:!0}))}function A(e,t){if(!T?.part)return $(t[1]);let n=uf(e,i)?.parts.filter(e=>e.ch===r.ch);return D(t[1],n?.length===1?n[0]:null)}let j=r.radPart>=0?v[r.radPart]?.[0]:``,ee=r.radPart>=0&&(v[r.radPart]?.[2]||v[r.radPart]?.[1])||``,te=a.isKanjiKnown?.(r.ch),ne=!!a.isMounted,F=!!a.canOpen?.({kind:`kanji`,char:r.ch}),I=r.kun[0]?.replace(/\./g,``)||r.on[0]||``,L=/^[ぁ-ゖァ-ヶー]+$/u.test(I)?{kind:`kanji`,word:r.ch,text:I}:null,R=e=>l(`Listen to ${e}`,`${e}を聞く`),se=Au()?.meta?.[r.ch],B=[];se?.jlpt&&B.push(se.jlpt),se?.g&&B.push(se.g<=6?l(`Grade ${se.g}`,`小${se.g}`):l(`Jōyō`,`常用`));let le=z(e,r),ue=`<button type="button" class="fw-pill-btn" data-k-next>${l(`Words`,`言葉`)} ${p+1} / ${u} →</button>`,de=oe({key:`k:${e}`,bx:0,by:-52,z:20,role:`centre`,cls:`fw-centre-kanji`,delay:0,html:`
        <div class="fw-kanji-halo" data-stroke-stage>
          <canvas class="fw-hero-cv"></canvas>
          <span class="fw-stroke-counter is-hidden" data-stroke-cnt></span>
        </div>
        <div class="fw-kanji-plate">
          <div class="fw-k-rd">${O()}${S||`—`}</div>
          ${d(r.meaning)?`<div class="fw-k-mean">${$(r.meaning)}</div>`:``}
          <div class="fw-k-sub">
            ${j?`${l(`Radical`,`部首`)} <button type="button" class="fw-inline-link" data-open-part="${r.radPart}"><b>${$(j)}</b>${d(ee)?` (${$(ee)})`:``}</button>${P.flow?``:` · `}`:``}
            ${r.strokes}画 · ${l(`${o.length} words`,`言葉${o.length}`)}${B.length?` · ${$(B.join(` · `))}`:``}
          </div>
          ${le}
          ${ae([`<button type="button" class="fw-pill-btn is-accent" data-fw-trace>${l(`筆 Stroke order`,`筆 書き順`)}</button>`,T?`<button type="button" class="fw-pill-btn" data-ear-own data-fw-speak aria-label="${$(R(T.text))}">♪ <span lang="ja" class="sky-voice-text">${$(T.text)}</span></button>`:`<button type="button" class="fw-pill-btn" data-ear-own data-fw-speak>${l(`♪ Listen`,`♪ 聞く`)}</button>`,F?`<button type="button" class="fw-pill-btn is-native" data-open-native>${l(`Open page ↗`,`開く ↗`)}</button>`:``],[`<button type="button" class="fw-pill-btn" data-fw-step>${l(`One stroke →`,`一画ずつ →`)}</button>`,T&&L?`<button type="button" class="fw-pill-btn" data-ear-own data-fw-isolated aria-label="${$(R(I))}">♪ <span lang="ja" class="sky-voice-text">${$(I)}</span></button>`:``,ne?``:`<button type="button" class="fw-pill-btn${te?` is-known`:``}" data-fw-known>${te?l(`✓ Known`,`✓ 覚えた`):l(`Mark known`,`覚えた`)}</button>`,u>1&&!s?ue:``,`<button type="button" class="fw-pill-btn" data-fly-corridor="${e}">${l(`Its family`,`仲間を見る`)}</button>`])}
        </div>
      `});de.el.querySelector(`[data-fw-source]`)?.addEventListener(`click`,k);let fe=de.el.querySelector(`[data-stroke-stage]`),pe=de.el.querySelector(`[data-stroke-cnt]`);_u(de.el.querySelector(`canvas`),r.ch,158);let me=Xu({containerEl:fe,ch:r.ch,onProgress(e,t){P.activeStrokePlayer===me&&pe&&(pe.textContent=`${e} / ${t}画`,pe.classList.remove(`is-hidden`))},onComplete(e){if(P.activeStrokePlayer!==me)return;let t=de.el.querySelector(`[data-fw-trace]`);t&&(t.textContent=e?l(`筆 Again`,`筆 もう一度`):l(`筆 No strokes yet`,`筆 なし`))}});P.activeStrokePlayer=me;let _e=()=>{if(P.activeStrokePlayer!==me||!fe.classList.contains(`is-tracing`)||!fe.classList.contains(`has-ink-relief`))return!1;me.closeTrace(),pe?.classList.add(`is-hidden`);let e=de.el.querySelector(`[data-fw-trace]`);return e&&(e.textContent=l(`筆 Stroke order`,`筆 書き順`)),!0};P.activeTrace={player:me,close:_e};let ve=e=>{if(P.activeStrokePlayer!==me)return;let t=wd(fe,{ch:r.ch,paths:e?.strokes?.[r.ch],radical:j,components:(r.parts||[]).map(e=>v[e]?.[0]),say:l});t&&(P.activeInkRelief=t)},ye=Au();ye?ve(ye):ku().then(ve).catch(()=>{});let be=t=>{if(t.stopPropagation(),t.currentTarget===fe&&_e()||P.activeStrokePlayer!==me)return;let n=de.el.querySelector(`[data-fw-trace]`);n&&(n.textContent=l(`筆 Writing…`,`筆 書いています`)),a.onPhoneticPing?.(e),me.play()};fe.addEventListener(`click`,be),de.el.querySelector(`[data-fw-trace]`)?.addEventListener(`click`,be),de.el.querySelector(`[data-fw-step]`)?.addEventListener(`click`,e=>{e.stopPropagation(),P.activeStrokePlayer===me&&me.step()}),de.el.querySelector(`[data-open-part]`)?.addEventListener(`click`,e=>{e.stopPropagation(),V(`p`,Number(e.currentTarget.dataset.openPart))}),de.el.querySelectorAll(`[data-open-k]`).forEach(e=>{e.addEventListener(`mouseenter`,()=>a.onPhoneticPing?.(Number(e.dataset.sndSeed||0))),e.addEventListener(`click`,t=>{t.stopPropagation(),V(`k`,Number(e.dataset.openK))})}),de.el.querySelector(`[data-fw-speak]`)?.addEventListener(`click`,e=>{e.stopPropagation();let t=T&&P.trail.at(-1)===C&&P.trail.at(-2)===w?df(w,C,i):null,n=t&&t.text===T.text&&t.reading===T.reading;a.onSpeak?.(e,T?n?{kind:`word`,word:T.text,text:T.reading}:null:L)}),de.el.querySelector(`[data-fw-isolated]`)?.addEventListener(`click`,e=>{e.stopPropagation(),a.onSpeak?.(e,L)}),de.el.querySelector(`[data-open-native]`)?.addEventListener(`click`,e=>{e.stopPropagation(),a.onOpenNative?.({kind:`kanji`,char:r.ch})}),de.el.querySelector(`[data-fw-known]`)?.addEventListener(`click`,e=>{e.stopPropagation();let t=a.onToggleKnownChars?.([r.ch]);e.currentTarget.classList.toggle(`is-known`,!!t),e.currentTarget.textContent=t?l(`✓ Known`,`✓ 覚えた`):l(`Mark known`,`覚えた`)});let xe=t=>{t.stopPropagation(),V(`k`,e,{page:p+1,keepTrail:!0})};de.el.querySelector(`[data-k-next]`)?.addEventListener(`click`,xe),de.el.querySelector(`[data-fly-corridor]`)?.addEventListener(`click`,t=>{t.stopPropagation(),he(),a.onFlyToKanji?.(e)});let Se=(r.parts||[]).slice(0,4);if(Se.length>0){let t={1:[[-380,-56,`left`]],2:[[-385,-56,`left`],[385,-56,`right`]],3:[[-405,-142,`left`],[405,-56,`right`],[-405,58,`left`]],4:[[-405,-148,`left`],[405,-148,`right`],[-405,54,`left`],[405,54,`right`]]},n=new Set([e]);Se.forEach((i,a)=>{let o=v[i];if(!o)return;let[s,c,u]=t[Se.length][a],p=i===r.radPart,m=i===r.soundPart,g=o[3],_=`p:${i}:${a}`,y=p?`<span class="fw-role-tag is-rad">${l(`RADICAL 部首`,`部首`)}</span>`:m?`<span class="fw-role-tag is-snd">${l(`SOUND 音`,`音`)} ${$(r.soundReading)}</span>`:`<span class="fw-role-tag">${l(`PART 部品`,`部品`)}</span>`;oe({key:_,bx:s,by:c,z:38,role:`part-hub`,cls:`fw-part-hub${p?` is-rad`:m?` is-snd`:``}`,delay:75+a*55,onClick:()=>g>=0&&g!==e?V(`k`,g):V(`p`,i),html:`
            ${y}
            <div class="fw-part-glyph">${$(o[0])}</div>
            <div class="fw-part-gloss">${$(m&&r.soundReading?l(`sound ${r.soundReading}`,f(o[1])):d(o[2])||f(o[1])||l(`component`,``))}</div>
            <div class="fw-part-cnt">${l(`${(x[i]||[]).length} kanji`,`漢字${(x[i]||[]).length}字`)}</div>
          `}),P.edges.push({aKey:de.key,bKey:_,kind:`cord`,bow:c<0?-14:14});let b=(x[i]||[]).filter(e=>!n.has(e)).slice(0,Se.length>=3?3:4),S=Se.length>=3?[[-205,-62],[-232,0],[-205,62]]:[[-200,-132],[-240,-46],[-240,44],[-200,128]];b.forEach((e,t)=>{n.add(e);let r=h[e];if(!r)return;let[i,o]=S[t],l=`kin:${a}:${e}`;oe({key:l,bx:s+(u===`right`?-i:i),by:c+o,z:-36,role:`kin`,cls:`fw-kin-kanji`,delay:165+a*45+t*35,onClick:()=>V(`k`,e),html:`
              <span class="fw-kin-ch">${$(r.ch)}</span>
              ${ie(r)}
            `}),P.edges.push({aKey:_,bKey:l,kind:`fam`,bow:o>0?12:-12})})})}else{let t=r.radPart>=0?r.radPart:M.get(r.ch),n=(t==null?[]:x[t]||[]).filter(t=>t!==e).slice(0,8),i=[[-360,-162],[-420,-82],[-420,2],[-360,82]],a=[[360,-162],[420,-82],[420,2],[360,82]];n.slice(0,4).forEach((e,t)=>{let n=h[e],[r,a]=i[t],o=`derL:${e}`;oe({key:o,bx:r,by:a,z:-28,role:`kin`,cls:`fw-kin-kanji`,delay:110+t*35,onClick:()=>V(`k`,e),html:`<span class="fw-kin-ch">${$(n.ch)}</span>${ie(n)}`}),P.edges.push({aKey:de.key,bKey:o,kind:`cord`,bow:a>0?14:-14})}),n.slice(4,8).forEach((e,t)=>{let n=h[e],[r,i]=a[t],o=`derR:${e}`;oe({key:o,bx:r,by:i,z:-28,role:`kin`,cls:`fw-kin-kanji`,delay:140+t*35,onClick:()=>V(`k`,e),html:`<span class="fw-kin-ch">${$(n.ch)}</span>${ie(n)}`}),P.edges.push({aKey:de.key,bKey:o,kind:`cord`,bow:i>0?-14:14})})}let Ce=[[0,-326],[-192,-304],[192,-304],[-375,-258],[375,-258]];_.forEach((n,i)=>{let a=g[n];if(!a)return;let[o,s]=Ce[i]||[0,-320],c=`kw:${n}`;oe({key:c,bx:o,by:s,z:-32,role:`ownword`,cls:`fw-arc-word${a[3]>=4?` is-gold`:``}`,delay:120+i*28,onClick:r=>{if(T&&n===w.id)return k(r);let i=P.trail[P.trail.length-1];if(P.flow&&i?.kind===`k`&&i.id===e){let e=r.currentTarget.querySelector(`.fw-sw-text`).getBoundingClientRect(),a=t.getBoundingClientRect();i.chosenRow={wi:n,page:i.page,top:t.scrollTop,mid:e.top+e.height/2-a.top}}V(`w`,n)},html:`
          <span class="fw-sw-furi">${A(n,a)}</span>
          <span class="fw-sw-text">${hf(a[0],r.ch)}</span>
          ${re(a[2])}
        `}),P.edges.push({aKey:de.key,bKey:c,kind:`fam`,bow:o>0?-12:12})}),s&&u>1&&oe({key:`kwmore`,bx:0,by:0,role:`more`,cls:`fw-more-node is-words`,delay:260,html:ue}).el.querySelector(`[data-k-next]`).addEventListener(`click`,xe);let we=N.getKanjiRelations(e);ce({centreKey:de.key,selfText:r.ch,mode:`kanji`,rels:we,by:274,z:10,delay:200})}function ue(e,t=0){let n=v[e];if(!n)return;let[r,i,a,o]=n,s=x[e]||[],c=Math.max(1,Math.ceil(s.length/16)),d=(t%c+c)%c,p=s.slice(d*16,d*16+16),m=oe({key:`p:${e}`,bx:0,by:0,z:22,role:`centre`,cls:`fw-centre-part`,delay:0,html:`
        <div class="fw-part-seal">${$(r)}</div>
        <div class="fw-part-meta">
          <div class="fw-k-rd">${$(f(i)||l(`component`,`部品`))}</div>
          ${u()?``:`<div class="fw-k-mean">${$(a||`visual part`)}</div>`}
          <div class="fw-k-sub">${l(`${s.length} kanji built with ${$(r)}`,`${$(r)} のある漢字 ${s.length}字`)}</div>
          <div class="fw-centre-actions">
            ${o>=0?`<button type="button" class="fw-pill-btn" data-open-k="${o}">${l(`Open ${$(r)} as a kanji →`,`漢字の ${$(r)} へ →`)}</button>`:``}
            ${c>1?`<button type="button" class="fw-pill-btn" data-p-next>${l(`Page`,`ページ`)} ${d+1} / ${c} →</button>`:``}
          </div>
        </div>
      `});m.el.querySelector(`[data-open-k]`)?.addEventListener(`click`,e=>{e.stopPropagation(),V(`k`,Number(e.currentTarget.dataset.openK))}),m.el.querySelector(`[data-p-next]`)?.addEventListener(`click`,t=>{t.stopPropagation(),V(`p`,e,{page:d+1,keepTrail:!0})});let g=p.slice(0,6);g.forEach((e,t)=>{let n=h[e];if(!n)return;let r=-Math.PI/2+t/Math.max(1,g.length)*Math.PI*2,i=Math.cos(r)*295,a=Math.sin(r)*205,o=`pkI:${e}`;oe({key:o,bx:i,by:a,z:16,role:`kin`,cls:`fw-kin-kanji is-gold-ring`,delay:75+t*35,onClick:()=>V(`k`,e),html:`
          <span class="fw-kin-rd">${$(n.on[0]||_f(n.kun,1))}</span>
          <span class="fw-kin-ch">${$(n.ch)}</span>
          ${ie(n)}
        `}),P.edges.push({aKey:m.key,bKey:o,kind:`cord`,bow:0})});let _=p.slice(6,16);_.forEach((e,t)=>{let n=h[e];if(!n)return;let r=-Math.PI/2+(t+.5)/Math.max(1,_.length)*Math.PI*2,i=Math.cos(r)*535,a=Math.sin(r)*320,o=`pkO:${e}`;oe({key:o,bx:i,by:a,z:-38,role:`kin`,cls:`fw-kin-kanji`,delay:165+t*28,onClick:()=>V(`k`,e),html:`
          <span class="fw-kin-ch">${$(n.ch)}</span>
          ${ie(n)}
        `}),P.edges.push({aKey:m.key,bKey:o,kind:`fam`,bow:10})})}function de(e){let t=O[e];if(!t)return;let n=[],r=new Set;for(let e of t.words||[]){let t=k.get(e);t!=null&&!r.has(t)&&(r.add(t),n.push(t))}let i=n.map(e=>({wi:e,text:g[e][0]})).sort((e,t)=>t.text.length-e.text.length),o=(t.ex||[]).slice(0,2).map(([e,t])=>{let n=e||``,r=[];for(;n.length;){let e=-1,t=null;for(let r of i){let i=n.indexOf(r.text);i>=0&&(e<0||i<e)&&(e=i,t=r)}if(!t){r.push({t:n,cut:$});break}e>0&&r.push({t:n.slice(0,e),cut:$}),r.push({t:t.text,html:`<button type="button" class="fw-sent-word-btn" data-open-w="${t.wi}">${$(t.text)}</button>`}),n=n.slice(e+t.text.length)}return`
        <div class="fw-g-ex">
          <div class="fw-sent-ja">${Yd(r)}</div>
          ${t&&!u()?`<div class="fw-sent-en">${$(t)}</div>`:``}
        </div>
      `}).join(``),s=oe({key:`g:${e}`,bx:0,by:26,z:22,role:`centre`,cls:`fw-centre-grammar`,delay:0,html:`
        <div class="fw-badge-row">
          <span class="fw-kind-tag is-gram">${l(`GRAMMAR`,`文法`)}</span>
          <span class="fw-jlpt-tag is-gram">${$(t.lv||`JLPT`)}</span>
        </div>
        <div class="fw-gram-title">${$(t.p)}</div>
        ${d(t.mEn)?`<div class="fw-gloss">${$(t.mEn)}</div>`:``}
        ${t.mJa?`<div class="fw-gram-ja">${Xd(t.mJa,$)}</div>`:``}
        ${t.form?`<div class="fw-gram-form"><span class="fw-form-tag">${l(`Form`,`形`)}</span> <span class="fw-form-ja">${Xd(t.form,$)}</span></div>`:``}
        ${o?`<div class="fw-g-ex-list">${o}</div>`:``}
        <div class="fw-centre-actions">
          <button type="button" class="fw-pill-btn" data-fw-exit>← ${$(a.getOriginLabel?.()||l(`Night sky`,`夜空`))}</button>
        </div>
      `});s.el.querySelectorAll(`[data-open-w]`).forEach(e=>{e.addEventListener(`click`,t=>{t.stopPropagation(),V(`w`,Number(e.dataset.openW))})}),s.el.querySelector(`[data-fw-exit]`)?.addEventListener(`click`,e=>{e.stopPropagation(),he()});let c=[[-430,-135],[430,-135],[-465,-25],[465,-25],[-450,88],[450,88],[-395,198],[395,198]];n.slice(0,8).forEach((e,t)=>{let n=g[e];if(!n)return;let[r,i]=c[t],a=r<0?`left`:`right`,o=`gw:${e}`;oe({key:o,bx:r,by:i,z:10,role:`subword`,cls:`fw-subword is-gram-word is-align-${a}`,delay:110+t*40,onClick:()=>V(`w`,e),html:`
          <span class="fw-sw-furi">${$(n[1])}</span>
          <span class="fw-sw-text">${$(n[0])}</span>
          ${re(n[2])}
        `}),P.edges.push({aKey:s.key,bKey:o,kind:`gram`,bow:i>0?14:-14})});let f=[];for(let n=0;n<O.length&&f.length<5;n++)n!==e&&O[n].lv===t.lv&&f.push(n);let p=[-380,-195,0,195,380];f.forEach((e,t)=>{let n=O[e],r=p[t],i=-295+Math.abs(r)*.14,a=`gsib:${e}`;oe({key:a,bx:r,by:i,z:-42,role:`sem`,cls:`fw-gram-sib`,delay:170+t*40,onClick:()=>V(`g`,e),html:`
          <span class="fw-sem-tag">${$(n.lv)}</span>
          <span class="fw-sem-word">${$(n.p)}</span>
          ${d(n.mEn)?`<span class="fw-sem-note">${$(n.mEn)}</span>`:``}
        `}),P.edges.push({aKey:s.key,bKey:a,kind:`sem`,bow:r>0?-16:16})})}function fe(){let e=P.trail[P.trail.length-1],t=e?.chosenRow;if(!P.flow||!t||P.cur?.kind!==`k`||e.kind!==`k`||e.id!==P.cur.id||t.page!==P.cur.page)return null;let n=P.nodes.find(e=>e.key===`kw:`+t.wi)?.el;return n?{el:n,saved:t}:null}function pe(){let e=fe();if(!e)return;let{el:n,saved:r}=e;if(n.classList.add(`is-return-row`),r.top<=0)return;t.scrollTop=r.top;let i=t.getBoundingClientRect(),a=n.querySelector(`.fw-sw-text`).getBoundingClientRect(),o=n.querySelector(`.fw-sw-furi`).getBoundingClientRect(),s=i.height/t.offsetHeight;if(!(s>0)||!Number.isFinite(s)||!a.height)return;let c=a.top+a.height/2-i.top,l=a.top+a.height/2-o.top+14*s,u=i.height-20*s-a.height/2;l<=u&&(t.scrollTop+=(c-pf(r.mid,l,u))/s)}function V(r,i,{page:o=0,sentIdx:s=0,keepTrail:c=!1,earlierVisit:l=!1}={}){let u=r===`k`&&(l||P.cur?.kind!==`k`||P.cur.id!==i),d=P.trail[P.trail.length-1];P.flow&&P.cur?.kind===`w`&&d?.kind===`w`&&P.cur.id===d.id&&(d.wordTop=t.scrollTop);let f=r===`w`?P.trail.find(e=>e.kind===r&&e.id===i)?.wordTop:0,p=c&&!l&&P.flow&&P.cur?.kind===r&&P.cur.id===i?t.scrollTop:f||0;if(F(),P.flow=m(),e.classList.toggle(`is-flow`,P.flow),P.cur={kind:r,id:i,page:o,sentIdx:s},P.openAt=performance.now(),P.tYaw=0,P.tPitch=0,!c){let e=te(r,i),t=P.trail.findIndex(e=>e.kind===r&&e.id===i);t>=0?(P.trail.length=t+1,P.trail[t].page=o,P.trail[t].sentIdx=s):(P.trail.push({kind:r,id:i,label:e,page:o,sentIdx:s}),P.trail.length>10&&P.trail.shift())}else if(P.trail.length){let e=P.trail[P.trail.length-1];e.page=o,e.sentIdx=s}r===`w`?B(i,s):r===`k`?le(i,o):r===`p`?ue(i,o):r===`g`&&de(i);let h=`http://www.w3.org/2000/svg`;P.svgRefs=P.edges.map(e=>{let t=document.createElementNS(h,`path`);t.setAttribute(`class`,`fw-edge is-${e.kind}`),n.appendChild(t);let r=null,i=null;return(e.kind===`cord`||e.kind===`gram`)&&(r=document.createElementNS(h,`circle`),r.setAttribute(`r`,`2.4`),r.setAttribute(`class`,`fw-dot is-${e.kind}`),i=document.createElementNS(h,`circle`),i.setAttribute(`r`,`2.4`),i.setAttribute(`class`,`fw-dot is-${e.kind}`),n.appendChild(r),n.appendChild(i)),{path:t,c0:r,c1:i}}),e.classList.remove(`is-hidden`),t.scrollTop=p,u&&pe(),ne(),requestAnimationFrame(()=>{I(),P.lastRenderSig=``,ye(.016)}),a.onStateChange?.(P.cur)}function me(n){let r=P.cur;if(r?.kind!==`w`||r.id!==n||c.aborted)return null;let i=P.trail,o=i[i.length-1];if(!o||o.kind!==`w`||o.id!==n)return null;o.wordTop=P.flow?t.scrollTop:0,P.cur=null,P.trail=[],F(),e.classList.add(`is-hidden`),ne(),a.onStateChange?.(null);let s=!1;return(e=null)=>{if(s||c.aborted||P.cur)return!1;if(s=!0,P.trail=i,e?.kind===`k`&&h[e.id]){let t=e.id;P.trail.push({kind:`k`,id:t,label:te(`k`,t),page:0,sentIdx:0,source:e.source}),P.trail.length>10&&P.trail.shift(),V(`k`,t,{keepTrail:!0})}else e?.kind===`w`&&e.id!==n&&g[e.id]?V(`w`,e.id):(V(`w`,n,{page:r.page,sentIdx:r.sentIdx,keepTrail:!0}),t.querySelector(`[data-follow-sky]`)?.focus({preventScroll:!0}));return!0}}function he(){P.cur&&(a.onBeforeClose?.(P.cur,fe()?.el),P.cur=null,P.trail=[],F(),e.classList.add(`is-hidden`),ne(),a.onStateChange?.(null),a.onClose?.())}function ge(){if(!P.cur)return!1;if(P.activeTrace?.close()||P.activeInkRelief?.cancelGrip?.())return!0;if(P.trail.length>1){P.trail.pop();let e=P.trail[P.trail.length-1];return V(e.kind,e.id,{page:e.page||0,sentIdx:e.sentIdx||0,keepTrail:!0}),!0}return he(),!0}function _e(e,t,n,r=10){let i=t-e.sx,a=n-e.sy,o=Math.max(24,e.halfW+r),s=Math.max(18,e.halfH+r),c=1/Math.max(Math.abs(i)/o,Math.abs(a)/s,1e-6);return c>=1?[e.sx,e.sy]:[e.sx+i*c,e.sy+a*c]}function ve(){P.cur&&V(P.cur.kind,P.cur.id,{page:P.cur.page||0,sentIdx:P.cur.sentIdx||0,keepTrail:!0})}function ye(e){if(!P.cur)return;if(P.flow!==m()){ve();return}if(P.flow)return;let{w:t,h:n}=ee(),r=pf(Math.min(t/1600,n/920),.62,1.08),i=t*.5,a=n*.51,o=P.tYaw+P.hoverX*.055,s=P.tPitch-P.hoverY*.038,c=1-Math.exp(-Math.min(e,.05)*9);P.yaw+=(o-P.yaw)*c,P.pitch+=(s-P.pitch)*c;let l=`${t}x${n}:${P.yaw.toFixed(4)}:${P.pitch.toFixed(4)}:${P.nodes.length}`;if(l===P.lastRenderSig)return;P.lastRenderSig=l;let u=Math.cos(P.yaw),d=Math.sin(P.yaw),f=Math.cos(P.pitch),p=Math.sin(P.pitch),h=1450,g=new Map;for(let e of P.nodes){let t=e.bx*u+e.z*d,n=-e.bx*d+e.z*u,o=e.by*f-n*p,s=e.by*p+n*f,c=h/(h+s);e.sx=i+t*r*c,e.sy=a+o*r*c;let l=r*c;e.el.style.transform=`translate3d(${e.sx.toFixed(1)}px, ${e.sy.toFixed(1)}px, 0) translate(-50%, -50%) scale(${l.toFixed(4)})`,e.el.style.zIndex=`${Math.round(500-s)}`,g.set(e.key,e)}for(let e=0;e<P.edges.length;e++){let t=P.edges[e],n=P.svgRefs?.[e];if(!n)continue;let i=g.get(t.aKey),a=g.get(t.bKey);if(!i||!a){n.path.setAttribute(`d`,``);continue}if(t.kind===`bond`){let e=i.sx,o=i.sy-i.halfH-8,s=a.sx,c=a.sy-a.halfH-8,l=(e+s)*.5,u=Math.min(o,c)+(t.bow||-130)*r;n.path.setAttribute(`d`,`M ${e.toFixed(1)} ${o.toFixed(1)} Q ${l.toFixed(1)} ${u.toFixed(1)} ${s.toFixed(1)} ${c.toFixed(1)}`);continue}let o=t.kind===`cord`?12:8,s=t.kind===`cord`?12:8,[c,l]=_e(i,a.sx,a.sy,o),[u,d]=_e(a,i.sx,i.sy,s),f=u-c,p=d-l,m=Math.hypot(f,p)||1;if(m<12){n.path.setAttribute(`d`,``);continue}let h=-p/m,_=f/m,v=(t.bow||0)*r,y=(c+u)*.5+h*v,b=(l+d)*.5+_*v;n.path.setAttribute(`d`,`M ${c.toFixed(1)} ${l.toFixed(1)} Q ${y.toFixed(1)} ${b.toFixed(1)} ${u.toFixed(1)} ${d.toFixed(1)}`),n.c0&&n.c1&&(n.c0.setAttribute(`cx`,c.toFixed(1)),n.c0.setAttribute(`cy`,l.toFixed(1)),n.c1.setAttribute(`cx`,u.toFixed(1)),n.c1.setAttribute(`cy`,d.toFixed(1)))}}function be(){return P.activeStrokePlayer?P.activeStrokePlayer.play():Promise.resolve(!1)}function xe(){F(),s.abort()}return{open:V,parkWord:me,close:he,stepBack:ge,refresh:ve,update:ye,destroy:xe,triggerStrokePlay:be,isOpen:()=>!!P.cur,getCurrent:()=>P.cur,getTrail:()=>P.trail}}var yf=e=>typeof e==`number`&&Number.isFinite(e),bf=(e,t,n)=>e<t?t:e>n?n:e,xf=e=>e<=0?0:e>=1?1:e,Sf=e=>e*e*(3-2*e),Cf=e=>e*e*e*(e*(e*6-15)+10);function wf(e){return!e||typeof e!=`object`||!yf(e.x)||!yf(e.y)||!yf(e.depth)||!yf(e.size)||e.depth<=0||e.size<=0?null:e}function Tf(e,t,n,r,i,a,o){if(!yf(e)||!yf(t)||!yf(n)||!yf(r)||n<=0||r<=0)return null;let s=a*.5/Math.tan(o*Math.PI/360)/r,c=(e-i*.5)/s,l=(a*.5-t)/s,u=n/s;return!yf(c)||!yf(l)||!yf(u)?null:{x:e,y:t,size:n,depth:r,viewX:c,viewY:l,worldSize:u}}function Ef(e,t,n){let r=e.size*.5,i=e.size*.5;return e.x-r>=0&&e.x+r<=t&&e.y-i>=0&&e.y+i<=n}function Df(e){if(!e||typeof e!=`object`)return null;let{origin:t,destination:n,width:r,height:i,fov:a,progress:o,treatment:s=`still`,reduced:c=!1}=e,{ink:l,pointer:u}=e;if(!yf(r)||!yf(i)||r<=0||i<=0||!yf(a)||a<=0||a>=180||!yf(o))return null;let d=wf(t),f=wf(n);if(!d||!f)return null;if(u==null)u=null;else if(typeof u!=`object`||!yf(u.x)||!yf(u.y))return null;if(l??={x:0,y:0},typeof l!=`object`||!yf(l.x)||!yf(l.y))return null;let p=xf(o),m=u!==null;if(c){let e=p<.5?d:f;return m?Tf(u.x-e.size*l.x,u.y-e.size*l.y,e.size,e.depth,r,i,a):Tf(e.x,e.y,e.size,e.depth,r,i,a)}if(!m&&(p===0||p===1)){let e=p===0?d:f;return Tf(e.x,e.y,e.size,e.depth,r,i,a)}let h=Math.log(d.depth)+(Math.log(f.depth)-Math.log(d.depth))*p,g=p===0?d.depth:p===1?f.depth:bf(Math.exp(h),Math.min(d.depth,f.depth),Math.max(d.depth,f.depth)),_=d.size+(f.size-d.size)*Cf(p);if(_=bf(_,Math.min(d.size,f.size),Math.max(d.size,f.size)),p>0&&p<1&&_<28&&(_=28),m)return Tf(u.x-_*l.x,u.y-_*l.y,_,g,r,i,a);let v=Sf(p),y=d.x+(f.x-d.x)*v,b=d.y+(f.y-d.y)*v,x=Math.min(r,i);return s===`lantern`?b-=x*.13*Math.sin(Math.PI*p):s===`ribbon`&&(y+=x*.18*Math.sin(2*Math.PI*p)),Ef(d,r,i)&&Ef(f,r,i)&&(_<=r&&(y=bf(y,_*.5,r-_*.5)),_<=i&&(b=bf(b,_*.5,i-_*.5))),Tf(y,b,_,g,r,i,a)}function Of(e,t,n){if(!Array.isArray(e)||!yf(t)||!yf(n))return null;let r=null,i=1/0;for(let a=0;a<e.length;a++){let o=e[a];if(!o||typeof o!=`object`||!yf(o.x)||!yf(o.y)||!yf(o.width)||!yf(o.height)||o.width<=0||o.height<=0||t<o.x||t>o.x+o.width||n<o.y||n>o.y+o.height)continue;let s=o.x+o.width*.5,c=o.y+o.height*.5,l=(t-s)*(t-s)+(n-c)*(n-c);l<i&&(i=l,r={box:o,index:a,cx:s,cy:c})}if(!r)return null;let{box:a,index:o,cx:s,cy:c}=r;return{char:a.char,ki:a.ki,index:o,ink:{x:(t-s)/a.width,y:(n-c)/a.height}}}function kf(e,t,n){if(!yf(e)||!yf(t)||!yf(n))return null;if(n<=0)return e;if(n>=1)return t;let r=n,i=r*r*r*(r*(r*6-15)+10);return e+(t-e)*i}var Af=new WeakMap,jf=/(-?(?:\d+\.?\d*|\.\d+))px/,Mf=/^\p{Script=Han}$/u,Nf=e=>typeof e==`number`&&Number.isFinite(e),Pf=e=>e<0?0:e>1?1:e;function Ff(e){if(typeof e!=`string`)return null;let t=jf.exec(e);if(!t)return null;let n=Number(t[1]);return Nf(n)&&n>0?n:null}function If(e,t){if(!e.length||!t.length)return null;let n=[],r=0;for(;r<e.length;){let i=[],a=[],o=0;for(;r<e.length&&o<t.length;){let t=e[r++];i.push(t);for(let e of t.boxes)a.push(e),o++}if(o!==t.length)return null;for(let e=0;e<t.length;e++)if(a[e].char!==t[e])return null;n.push({calls:i,boxes:a,start:-1,length:a.length})}return n.length?n:null}function Lf(e,t){if(!e.matrix||typeof e.transformUv!=`function`||e.mapping!==300)return null;let n=t.clone().applyMatrix3(e.matrix);if(!Nf(n.x)||!Nf(n.y)||n.x<-1e-9||n.x>1.000000001||n.y<-1e-9||n.y>1.000000001)return null;let r=t.clone();return e.transformUv(r),!Nf(r.x)||!Nf(r.y)?null:(r.x=Pf(r.x),r.y=Pf(r.y),r)}function Rf(e,t){let n=e.getX(t),r=e.getY(t);return Nf(n)&&Nf(r)?new U(n,r):null}function zf(e,t,n){let r=e.getX(t),i=e.getY(t),a=e.getZ(t);return!Nf(r)||!Nf(i)||!Nf(a)?null:new W(r,i,a).applyMatrix4(n)}function Bf(e,t,n,r,i){let a=e.object,o=a&&a.geometry,s=e.face;if(!o||!s||!e.uv||!Nf(e.uv.x)||!Nf(e.uv.y))return null;let c=s.a|0,l=s.b|0,u=s.c|0;if(c<0||l<0||u<0||c===l||c===u||l===u)return null;let d=o.getAttribute&&o.getAttribute(`position`),f=o.getAttribute&&o.getAttribute(`uv`);if(!d||!f||!d.count||!f.count||c>=d.count||l>=d.count||u>=d.count||c>=f.count||l>=f.count||u>=f.count)return null;let p=zf(d,c,a.matrixWorld),m=zf(d,l,a.matrixWorld),h=zf(d,u,a.matrixWorld),g=Rf(f,c),_=Rf(f,l),v=Rf(f,u);if(!p||!m||!h||!g||!_||!v)return null;let y=_.x-g.x,b=_.y-g.y,x=v.x-g.x,S=v.y-g.y,C=y*S-x*b;if(!Nf(C)||Math.abs(C)<1e-14)return null;let w=e.uv.x-g.x,T=e.uv.y-g.y,E=(w*S-T*x)/C,D=(y*T-b*w)/C,O=1-E-D;if(!Nf(O)||!Nf(E)||!Nf(D))return null;let k=new W().addScaledVector(p,O).addScaledVector(m,E).addScaledVector(h,D),A=Math.max(1,p.distanceTo(m),p.distanceTo(h),m.distanceTo(h)),j=Math.max(1,Math.abs(p.x),Math.abs(p.y),Math.abs(p.z),Math.abs(e.point.x),Math.abs(e.point.y),Math.abs(e.point.z)),M=A*1e-6+j*2**-52*128;if(!Nf(k.x)||k.distanceToSquared(e.point)>M*M)return null;let N=Lf(t,g),P=Lf(t,_),ee=Lf(t,v);if(!N||!P||!ee)return null;let te=P.x-N.x,ne=P.y-N.y,F=ee.x-N.x,re=ee.y-N.y,ie=te*re-F*ne;if(!Nf(ie)||Math.abs(ie)<1e-14)return null;let ae=new W().subVectors(m,p),oe=new W().subVectors(h,p),I=new W().addScaledVector(ae,re).addScaledVector(oe,-ne).multiplyScalar(1/ie),L=new W().addScaledVector(oe,te).addScaledVector(ae,-F).multiplyScalar(1/ie);return[I.x,I.y,I.z,L.x,L.y,L.z].every(Nf)?{across:I.multiplyScalar(n.width/r),down:L.multiplyScalar(n.height/i),transformedHit:Lf(t,e.uv)}:null}function Vf(e,t,n,r){if(e&&typeof e.fillText==`function`){e.fillText(t,n,r);try{let i=e.canvas;if(!i||!Nf(i.width)||!Nf(i.height)||i.width<=0||i.height<=0||typeof t!=`string`||e.textAlign!==`center`||e.textBaseline!==`middle`||typeof e.font!=`string`||typeof e.fillStyle!=`string`)return;let a=[...t];if(!a.length)return;let o=Ff(e.font);if(!o)return;let s=[],c=0;for(let t of a){let n=e.measureText(t),r=n&&n.width;if(!Nf(r)||r<=0)return;s.push(r),c+=r}if(!Nf(c)||c<=0||!Nf(n)||!Nf(r))return;let l=n-c*.5,u=[];for(let e=0;e<a.length;e++)u.push({char:a[e],x:l,y:r-o*.5,width:s[e],height:o}),l+=s[e];let d=Af.get(i);d&&d.width===i.width&&d.height===i.height||(d={width:i.width,height:i.height,calls:[]},Af.set(i,d)),d.calls.push({font:e.font,color:e.fillStyle,boxes:u})}catch{}}}function Hf(e,t,n){try{if(!e||typeof e!=`object`||!t||typeof t!=`object`||typeof t.text!=`string`||!t.text.length||!n||typeof n.has!=`function`||typeof n.get!=`function`)return null;let r=e.object,i=e.face,a=e.point;if(!r||!r.matrixWorld||!r.geometry||!i||!a||!e.uv||!Nf(a.x)||!Nf(a.y)||!Nf(a.z)||!Nf(e.uv.x)||!Nf(e.uv.y))return null;let o=r.material,s=i.materialIndex==null?0:i.materialIndex;if(!Number.isInteger(s)||s<0)return null;let c=Array.isArray(o)?o[s]:o;if(!c||!c.map)return null;let l=c.map,u=l.image;if(!u||typeof u!=`object`)return null;let d=Af.get(u);if(!d||!Array.isArray(d.calls)||!d.calls.length||d.width!==u.width||d.height!==u.height||!Nf(d.width)||!Nf(d.height)||d.width<=0||d.height<=0||typeof l.flipY!=`boolean`)return null;let f=[...t.text],p=If(d.calls,f);if(!p)return null;let m=0,h=[];for(let e of p){e.start=m;for(let t of e.boxes)h.push(t);m+=e.length}let g=Bf(e,l,h[0],d.width,d.height);if(!g||!g.transformedHit)return null;let _=Of(h,g.transformedHit.x*d.width,g.transformedHit.y*d.height);if(!_||!Number.isInteger(_.index))return null;let v=h[_.index];if(!v)return null;let y=null,b=-1;for(let e of p)if(_.index>=e.start&&_.index<e.start+e.length){y=e,b=_.index-e.start;break}if(!y||b<0||b>=f.length)return null;let x=_.char;if(x!==f[b]||!Mf.test(x)||!n.has(x))return null;let S=n.get(x);if(!Nf(S))return null;let C=null;for(let e of y.calls)if(e.boxes.indexOf(v)!==-1){C=e;break}if(!C)return null;let w=Bf(e,l,v,d.width,d.height);if(!w||!w.transformedHit)return null;let T=a.clone().addScaledVector(w.across,-_.ink.x).addScaledVector(w.down,-_.ink.y);return{char:x,ki:S,index:b,font:C.font,color:C.color,ink:_.ink,center:T,across:w.across,down:w.down}}catch{return null}}var Uf=(e,t,n)=>e<t?t:e>n?n:e;function Wf(){let e=[];function t(t,n,r,i,a,o,s=`building`){t>n&&([t,n]=[n,t]),r>i&&([r,i]=[i,r]),a>o&&([a,o]=[o,a]),e.push({minX:t,maxX:n,minY:r,maxY:i,minZ:a,maxZ:o,tag:s})}function n(e,n,r,i,a,o,s=`building`){t(e-i*.5,e+i*.5,n-a*.5,n+a*.5,r-o*.5,r+o*.5,s)}function r(t,n=.92,r=1.48){let i=!1;if(t.y<r&&(t.y=r,i=!0),t.y>76)return i;let a=n*n;for(let o=0;o<3;o++){let o=!1;for(let s=0;s<e.length;s++){let c=e[s];if(t.x+n<=c.minX||t.x-n>=c.maxX||t.y+n<=c.minY||t.y-n>=c.maxY||t.z+n<=c.minZ||t.z-n>=c.maxZ)continue;let l=Uf(t.x,c.minX,c.maxX),u=Uf(t.y,c.minY,c.maxY),d=Uf(t.z,c.minZ,c.maxZ),f=t.x-l,p=t.y-u,m=t.z-d,h=f*f+p*p+m*m;if(h===0){let e=t.x-c.minX,a=c.maxX-t.x,s=t.y-c.minY,l=c.maxY-t.y,u=t.z-c.minZ,d=c.maxZ-t.z,f=Math.min(e,a,l,u,d,c.tag===`viaduct`?s:1/0);f===e?t.x=c.minX-n:f===a?t.x=c.maxX+n:f===l?t.y=c.maxY+n:f===s?t.y=Math.max(r,c.minY-n):t.z=f===u?c.minZ-n:c.maxZ+n,o=!0,i=!0}else if(h<a){let e=Math.sqrt(h),a=n-e;t.x+=f/e*a,t.y+=p/e*a,t.z+=m/e*a,t.y<r&&(t.y=r),o=!0,i=!0}}if(!o)break}return i}function i(e,t,n,i=.95){let a=new W(e,t,n),o=a.x,s=a.y,c=a.z;return r(a,i,.5),Math.hypot(a.x-o,a.y-s,a.z-c)<.05}return{boxes:e,addBox:t,addCenteredBox:n,resolvePoint:r,isPointClear:i}}var Gf=Object.freeze({length:12.2,pitch:12.6,height:2.95,depth:2.5,halfCount:2}),Kf=.65625,qf=.15625*Gf.height;function Jf(e,t){return t?0:(e*5.8+56)%148-74}function Yf(e){return Math.max(-Gf.halfCount,Math.min(Gf.halfCount,Math.round(e/Gf.pitch)))*Gf.pitch}function Xf(e,t){let n=t-e,r=Math.abs(n-Yf(n)),i=Math.min(1,Math.max(0,(Gf.length*.5-r)/2.5));return i*i*(3-2*i)}function Zf(e,t,n){let r=t-n,i=Math.min(1,Math.max(0,(t+42)/14));return{sampleX:e+(e*(n+42)/Math.max(14,t+42)-e)*i,strength:r>0?1/(1+16e-5*r*r):0}}function Qf(e,t,n,r){let i=e.emissiveMap===e.map?e.emissive:e.color,{r:a,g:o,b:s}=i,{sampleX:c,strength:l}=Zf(t,n,r);return(e,t)=>{let n=Xf(e,c)*l*t;i.setRGB(a*(1+.18*n),o*(1+.095*n),s*(1+.026*n))}}var $f=`
  uniform vec4 uCoach;
  uniform sampler2D uCoachMap;
  vec3 coachImage(vec3 origin, vec3 ray, float blur) {
    float span = origin.z - uCoach.z;
    if (span <= 3.0 || ray.z >= -0.03 || uCoach.w <= 0.0) return vec3(0.0);
    vec2 hit = origin.xy + ray.xy * (span / -ray.z);
    float band = 0.52 + blur * span;
    float high = abs(hit.y - uCoach.y) / band;
    float dx = hit.x - uCoach.x;
    if (high >= 1.0 || abs(dx) >= ${(Gf.pitch*Gf.halfCount+Gf.length*.5).toFixed(2)}) return vec3(0.0);

    // Intersection with the near mouth of the alley. A ray through a shop wall has no glint.
    float atMouth = mix(origin.x, hit.x, clamp((origin.z + 42.0) / span, 0.0, 1.0));
    float mouth = smoothstep(-42.0, -40.0, origin.z) * smoothstep(3.0, 3.65, abs(atMouth));
    // The parapet is about one metre in front of the glass, its top at y=13.8.
    float clearance = smoothstep(13.76, 14.05, mix(uCoach.y, origin.y, 1.0 / span));
    float body = dx - ${Gf.pitch.toFixed(2)} * floor(dx / ${Gf.pitch.toFixed(2)} + 0.5);
    float u = body / ${Gf.length.toFixed(2)} + 0.5;
    if (u <= 0.0 || u >= 1.0 || mouth >= 1.0 || clearance <= 0.0) return vec3(0.0);
    vec3 pane = textureLod(uCoachMap, vec2(u, ${Kf.toFixed(5)}), 2.0).rgb;
    float opening = smoothstep(0.12, 0.47, pane.r);
    float footprint = 1.0 - smoothstep(0.0, 1.0, high);
    return pane * (uCoach.w * footprint * opening * clearance * (1.0 - mouth));
  }
`,ep=`"Shippori Mincho B1", "Hiragino Mincho ProN", "Yu Mincho", Georgia, serif`,tp=`"Yuji Syuku", "Shippori Mincho B1", "Hiragino Mincho ProN", serif`,np=`"Hiragino Sans", "Noto Sans JP", system-ui, sans-serif`;function rp(e){let t=Math.sin(e*127.1+311.7)*43758.5453123;return t-Math.floor(t)}function ip(e){return e.attributes.uv&&!e.attributes.uv2&&e.setAttribute(`uv2`,e.attributes.uv.clone()),e}var ap=[{id:`machiya-soba`,establishmentType:`soba`,hero:!0,side:-1,zCenter:13.4,frontageM:5.5,depthM:8.8,storeys:2,groundH:2.85,upperH:2.55,setbackX:3.62,eaveProj:.8,recessDepth:.65,interiorDepth:3.5,facadeMaterialSet:`yakisugi-shikkui`,interiorArchetype:`soba`,mainInteractiveText:`蕎麦`,fallbackWords:[`蕎麦`,`名物`,`和食`],norenText:`蕎麦`,subPlaqueText:`名物`,lightTempHex:Pl.tempSoba,lightIntensity:7.2,exteriorAccent:`#14233e`,weatherSeed:11},{id:`tea-ceramics`,establishmentType:`tea`,hero:!0,side:1,zCenter:13,frontageM:5.3,depthM:8.6,storeys:2,groundH:2.85,upperH:2.5,setbackX:3.68,eaveProj:.78,recessDepth:.55,interiorDepth:3.3,facadeMaterialSet:`naturalCedar-shikkui`,interiorArchetype:`tea`,mainInteractiveText:`陶器`,fallbackWords:[`陶器`,`工芸`,`伝統`],norenText:`陶器`,subPlaqueText:`工芸`,glassDecalText:`陶器 · 伝統工芸`,lightTempHex:Pl.tempTea,lightIntensity:6.4,exteriorAccent:`#3d6658`,weatherSeed:23},{id:`antique-bookshop`,establishmentType:`bookshop`,hero:!0,side:-1,zCenter:6.8,frontageM:4.9,depthM:8.2,storeys:2,groundH:2.9,upperH:2.65,setbackX:3.74,eaveProj:.68,recessDepth:.52,interiorDepth:3.5,facadeMaterialSet:`timber-creamPlaster`,interiorArchetype:`bookshop`,mainInteractiveText:`書物`,fallbackWords:[`書物`,`書店`,`文学`],subPlaqueText:`書道`,glassDecalText:`書物 · 文学堂`,hoursText:`11:00–21:00`,lightTempHex:Pl.tempBookshop,lightIntensity:6.8,exteriorAccent:`#7a5a3a`,weatherSeed:37},{id:`showa-kissaten`,establishmentType:`kissaten`,hero:!0,side:1,zCenter:6,frontageM:5.6,depthM:9,storeys:2,groundH:2.95,upperH:2.75,setbackX:3.6,eaveProj:.74,recessDepth:.58,interiorDepth:3.6,facadeMaterialSet:`greenTile-creamPlaster`,interiorArchetype:`kissaten`,mainInteractiveText:`喫茶店`,fallbackWords:[`喫茶店`,`喫茶`,`紅茶`],fasciaText:`喫茶店`,glassDecalText:`音楽 · 紅茶`,enamelText:`喫茶`,lightTempHex:Pl.tempKissaten,lightIntensity:7,exteriorAccent:`#1c3b32`,weatherSeed:47},{id:`traditional-izakaya`,establishmentType:`izakaya`,hero:!0,side:-1,zCenter:.5,frontageM:4.4,depthM:8.4,storeys:2,groundH:2.65,upperH:2.45,setbackX:3.56,eaveProj:.84,recessDepth:.62,interiorDepth:3.4,facadeMaterialSet:`yakisugi-wood`,interiorArchetype:`izakaya`,mainInteractiveText:`酒場`,fallbackWords:[`酒場`,`刺身`,`定食`],norenText:`酒場`,subPlaqueText:`定食`,lanternTexts:[`刺身`,`酒場`],lightTempHex:Pl.tempIzakaya,lightIntensity:7.4,exteriorAccent:`#983526`,weatherSeed:59},{id:`neighborhood-pharmacy`,establishmentType:`pharmacy`,hero:!0,side:1,zCenter:-1.4,frontageM:5.8,depthM:9.2,storeys:2,groundH:3,upperH:2.9,setbackX:3.7,eaveProj:.65,recessDepth:.5,interiorDepth:3.3,facadeMaterialSet:`pharmacyTile`,interiorArchetype:`pharmacy`,mainInteractiveText:`薬局`,fallbackWords:[`薬局`,`医院`,`案内`],fasciaText:`京都薬局`,hoursText:`9:00–20:30`,lightTempHex:Pl.tempPharmacy,lightIntensity:6.2,exteriorAccent:`#3d8873`,weatherSeed:71},{id:`quiet-shutter-ma`,establishmentType:`closed`,hero:!0,side:-1,zCenter:-5.4,frontageM:4.6,depthM:8,storeys:2,groundH:2.75,upperH:2.6,setbackX:3.68,eaveProj:.62,recessDepth:.25,interiorDepth:.4,facadeMaterialSet:`shutter-plaster`,interiorArchetype:`closed`,mainInteractiveText:null,fallbackWords:[],lightTempHex:`#d9873f`,lightIntensity:0,exteriorAccent:`#2b3442`,weatherSeed:83}],op=[{id:`back-kimono`,side:-1,zCenter:20.6,frontageM:5.2,storeys:2,type:`craft`,mainWord:`織物`,style:`machiya`,temp:`#f0b86e`},{id:`back-fan`,side:1,zCenter:20.2,frontageM:5.2,storeys:2,type:`craft`,mainWord:`扇子`,style:`urban`,temp:`#e6ca96`},{id:`sec-ryokan`,side:1,zCenter:-9.6,frontageM:6.4,storeys:3,type:`ryokan`,mainWord:`旅館`,style:`machiya`,temp:`#efa956`},{id:`sec-textile`,side:-1,zCenter:-12.6,frontageM:5.8,storeys:2,type:`craft`,mainWord:`織物`,style:`machiya`,temp:`#f09e4c`},{id:`sec-gallery`,side:1,zCenter:-17.4,frontageM:5.4,storeys:3,type:`gallery`,mainWord:`絵画`,style:`urban`,temp:`#d5dde8`},{id:`sec-sento`,side:-1,zCenter:-20.6,frontageM:6.6,storeys:2,type:`sento`,mainWord:`温泉`,style:`machiya`,temp:`#f0b05e`},{id:`sec-carving`,side:1,zCenter:-25.4,frontageM:5.8,storeys:3,type:`craft`,mainWord:`彫刻`,style:`urban`,temp:`#e5c488`},{id:`sec-wagashi`,side:-1,zCenter:-28.8,frontageM:5.4,storeys:2,type:`sweets`,mainWord:`菓子`,style:`machiya`,temp:`#f2c178`},{id:`sec-theater`,side:1,zCenter:-34.2,frontageM:6.4,storeys:4,type:`theater`,mainWord:`劇場`,style:`urban`,temp:`#eaab5c`},{id:`sec-artisan`,side:-1,zCenter:-35.4,frontageM:5.8,storeys:3,type:`craft`,mainWord:`職人`,style:`machiya`,temp:`#e89d4e`},{id:`far-fan-l`,side:-1,zCenter:-68,frontageM:6.8,storeys:3,type:`craft`,mainWord:`扇子`,style:`machiya`,temp:`#efa656`},{id:`far-museum-r`,side:1,zCenter:-68.5,frontageM:6.6,storeys:4,type:`gallery`,mainWord:`美術館`,style:`urban`,temp:`#e8b66c`},{id:`far-kimono-r`,side:1,zCenter:-77.5,frontageM:7.2,storeys:3,type:`craft`,mainWord:`着物`,style:`urban`,temp:`#dfc89a`},{id:`far-temple-l`,side:-1,zCenter:-78,frontageM:6.4,storeys:2,type:`machiya`,mainWord:`寺院`,style:`machiya`,temp:`#eca252`},{id:`far-trad-r`,side:1,zCenter:-92,frontageM:8.2,storeys:3,type:`urban`,mainWord:`伝統`,style:`machiya`,temp:`#ea9b48`}];function sp(e,t=``,{darkWood:n=!0,vertical:r=!0}={}){let i=r?192:512,a=r?512:144,o=document.createElement(`canvas`);o.width=i,o.height=a;let s=o.getContext(`2d`),c=s.createLinearGradient(0,0,i,a);n?(c.addColorStop(0,`#18120e`),c.addColorStop(.5,`#261c15`),c.addColorStop(1,`#140f0c`)):(c.addColorStop(0,`#5a432d`),c.addColorStop(.55,`#473321`),c.addColorStop(1,`#2f2115`)),s.fillStyle=c,s.fillRect(0,0,i,a);for(let t=0;t<(r?i:a);t+=2)s.fillStyle=rp(t*9+e.charCodeAt(0))>.56?`rgba(218,186,142,0.032)`:`rgba(0,0,0,0.16)`,r?s.fillRect(t,0,1.5,a):s.fillRect(0,t,i,1.5);let l=s.createLinearGradient(0,a*.65,0,a);l.addColorStop(0,`rgba(0,0,0,0)`),l.addColorStop(1,`rgba(4,4,6,0.48)`),s.fillStyle=l,s.fillRect(0,a*.65,i,a*.35),s.strokeStyle=`rgba(8,8,10,0.72)`,s.lineWidth=8,s.strokeRect(4,4,i-8,a-8),s.strokeStyle=n?`rgba(212,178,118,0.22)`:`rgba(20,14,10,0.42)`,s.lineWidth=2,s.strokeRect(12,12,i-24,a-24),s.textAlign=`center`,s.textBaseline=`middle`;let u=[...e];if(r){let e=(a-84)/Math.max(1,u.length);s.font=`500 ${Math.min(150,Math.floor(e*.86))}px ${tp}`,u.forEach((t,r)=>{let a=42+e*(r+.5);s.fillStyle=`rgba(4,3,2,0.75)`,s.fillText(t,i*.5+2,a+3),s.fillStyle=n?`#f2deb0`:`#160f0a`,Vf(s,t,i*.5,a)})}else s.font=`500 ${Math.min(76,Math.floor((i-48)/Math.max(2,u.length)*.88))}px ${ep}`,s.fillStyle=`rgba(4,3,2,0.75)`,s.fillText(e,i*.5+2,a*.52+2),s.fillStyle=n?`#dfc89a`:`#160f0a`,Vf(s,e,i*.5,a*.52);s.fillStyle=`#8f2c1f`,s.fillRect(i-34,a-38,16,16),t&&r&&(s.fillStyle=n?`rgba(216,192,148,0.52)`:`rgba(24,16,10,0.55)`,s.font=`500 14px ${ep}`,s.fillText(t.slice(0,6),i*.44,a-28));let d=new ci(o);return d.colorSpace=k,d.anisotropy=8,d}function cp(e,t=``,{coreHex:n=`#f0c074`,midHex:r=`#b87638`,edgeHex:i=`#4b2a14`,inkHex:a=`#140c08`,accentHex:o=`#982d1e`}={}){let s=document.createElement(`canvas`);s.width=224,s.height=512;let c=s.getContext(`2d`);c.fillStyle=`#14100d`,c.fillRect(0,0,224,512);let l=c.createRadialGradient(112,225.28,14,112,245.76,266.24);l.addColorStop(0,n),l.addColorStop(.55,r),l.addColorStop(1,i),c.fillStyle=l,c.fillRect(18,20,188,472);for(let t=20;t<492;t+=3)c.fillStyle=rp(t*11+e.charCodeAt(0))>.5?`rgba(255,244,218,0.04)`:`rgba(32,16,6,0.06)`,c.fillRect(18,t,188,1.5);c.fillStyle=`#18120e`,c.fillRect(18,54,188,6),c.fillRect(18,440,188,6);let u=[...e],d=368/Math.max(1,u.length),f=Math.min(158,Math.floor(d*.92));c.textAlign=`center`,c.textBaseline=`middle`,c.font=`500 ${f}px ${tp}`,c.fillStyle=a,u.forEach((e,t)=>Vf(c,e,112,66+d*(t+.5))),c.fillStyle=o,c.fillRect(182,458,14,14),t&&(c.fillStyle=`rgba(20,12,8,0.72)`,c.font=`500 15px ${ep}`,c.fillText(t.slice(0,7),98.56,466));let p=new ci(s);return p.colorSpace=k,p.anisotropy=8,p}function lp(e,{bgCore:t=`#182b24`,bgEdge:n=`#0c1613`,fgHex:r=`#e6d6b4`,accentHex:i=`#b38b4d`,sub:a=``}={}){let o=document.createElement(`canvas`);o.width=512,o.height=144;let s=o.getContext(`2d`);s.fillStyle=`#111419`,s.fillRect(0,0,512,144);let c=s.createRadialGradient(256,69.12,20,256,72,286.72);c.addColorStop(0,t),c.addColorStop(1,n),s.fillStyle=c,s.fillRect(10,10,492,124);let l=s.createLinearGradient(0,10,0,42);l.addColorStop(0,`rgba(0,0,0,0.42)`),l.addColorStop(1,`rgba(0,0,0,0)`),s.fillStyle=l,s.fillRect(10,10,492,32),s.strokeStyle=i,s.lineWidth=2,s.strokeRect(16,16,480,112),s.textAlign=`center`,s.textBaseline=`middle`,s.fillStyle=r,s.font=`500 ${e.length<=3?88:e.length<=5?74:52}px ${ep}`,Vf(s,e,256,a?144*.46:74.88),a&&(s.fillStyle=i,s.font=`500 15px ${np}`,s.fillText(a,256,120.96));let u=new ci(o);return u.colorSpace=k,u.anisotropy=8,u}function up(e,t=``,{bgTop:n=`#1c2f28`,bgBot:r=`#0f1b17`,fgHex:i=`#e6d8ba`,accentHex:a=`#b38a4d`,pharmacyCross:o=!1}={}){let s=document.createElement(`canvas`);s.width=208,s.height=512;let c=s.getContext(`2d`);c.fillStyle=`#11151b`,c.fillRect(0,0,208,512);let l=c.createRadialGradient(104,230.4,16,104,256,276.48);l.addColorStop(0,n),l.addColorStop(1,r),c.fillStyle=l,c.fillRect(12,12,184,488);let u=c.createLinearGradient(0,440,0,512);u.addColorStop(0,`rgba(0,0,0,0)`),u.addColorStop(1,`rgba(4,6,8,0.44)`),c.fillStyle=u,c.fillRect(12,440,184,60),c.strokeStyle=`rgba(218,196,154,0.22)`,c.lineWidth=2,c.strokeRect(18,18,172,476);let d=40;o&&(c.fillStyle=`#338d6f`,c.fillRect(80,38,48,14),c.fillRect(97,21,14,48),d=88);let f=[...e],p=(512-d-72)/Math.max(1,f.length),m=Math.min(150,Math.floor(p*.9));c.textAlign=`center`,c.textBaseline=`middle`,c.font=`500 ${m}px ${ep}`,c.fillStyle=i,f.forEach((e,t)=>Vf(c,e,104,d+p*(t+.5))),o||(c.fillStyle=a,c.fillRect(170,466,16,16)),t&&(c.fillStyle=`rgba(225,212,188,0.62)`,c.font=`500 14px ${ep}`,c.fillText(t.slice(0,7),91.52,476));let h=new ci(s);return h.colorSpace=k,h.anisotropy=8,h}function dp(e,t=`#8c2315`,n=`#f5a654`){let r=document.createElement(`canvas`);r.width=512,r.height=512;let i=r.getContext(`2d`),a=i.createLinearGradient(0,0,0,512);a.addColorStop(0,`#180906`),a.addColorStop(.16,t),a.addColorStop(.48,n),a.addColorStop(.54,n),a.addColorStop(.84,t),a.addColorStop(1,`#180906`),i.fillStyle=a,i.fillRect(0,0,512,512);let o=i.createRadialGradient(128,256,12,128,256,145);o.addColorStop(0,`rgba(255,244,205,0.45)`),o.addColorStop(1,`rgba(255,160,60,0)`),i.fillStyle=o,i.fillRect(0,0,256,512);let s=i.createRadialGradient(384,256,12,384,256,145);s.addColorStop(0,`rgba(255,244,205,0.45)`),s.addColorStop(1,`rgba(255,160,60,0)`),i.fillStyle=s,i.fillRect(256,0,256,512),i.fillStyle=`rgba(20,8,4,0.42)`;for(let e=42;e<470;e+=22)i.fillRect(0,e,512,2.5);i.fillStyle=`#0e0b0a`,i.fillRect(0,0,512,40),i.fillRect(0,472,512,40);let c=[...e].slice(0,3);i.textAlign=`center`,i.textBaseline=`middle`,i.fillStyle=`#120a07`,i.font=`500 ${c.length===1?164:c.length===2?116:84}px ${tp}`;for(let e of[128,384])c.length===1?Vf(i,c[0],e,266.24):c.length===2?(Vf(i,c[0],e,184.32),Vf(i,c[1],e,337.92)):(Vf(i,c[0],e,138.24),Vf(i,c[1],e,261.12),Vf(i,c[2],e,384));let l=new ci(r);return l.colorSpace=k,l.anisotropy=8,l}function fp(e,{clothTop:t=`#101d36`,clothBot:n=`#192b4c`,inkHex:r=`#eae2d0`,glowHem:i=`rgba(245,176,92,0.16)`}={}){let a=document.createElement(`canvas`);a.width=512,a.height=256;let o=a.getContext(`2d`);o.clearRect(0,0,512,256);let s=[[0,164],[174,338],[348,512]],c=o.createLinearGradient(0,0,0,256);c.addColorStop(0,t),c.addColorStop(1,n),o.fillStyle=c,o.fillRect(0,0,512,42);for(let[e,t]of s){o.fillStyle=c,o.fillRect(e,40,t-e,216);let n=o.createLinearGradient(e,0,t,0);n.addColorStop(0,`rgba(0,0,0,0.22)`),n.addColorStop(.28,`rgba(255,255,255,0.03)`),n.addColorStop(.72,`rgba(0,0,0,0.08)`),n.addColorStop(1,`rgba(0,0,0,0.24)`),o.fillStyle=n,o.fillRect(e,40,t-e,216);let r=o.createLinearGradient(0,158.72,0,256);r.addColorStop(0,`rgba(0,0,0,0)`),r.addColorStop(1,i),o.fillStyle=r,o.fillRect(e,158.72,t-e,97.28)}for(let e=0;e<256;e+=3)o.fillStyle=rp(e*7)>.5?`rgba(255,245,230,0.028)`:`rgba(0,0,0,0.08)`,o.fillRect(0,e,512,1);o.strokeStyle=`rgba(234,226,208,0.26)`,o.lineWidth=2,o.beginPath(),o.arc(82,142,24,0,Math.PI*2),o.stroke(),o.beginPath(),o.arc(430,142,24,0,Math.PI*2),o.stroke(),o.textAlign=`center`,o.textBaseline=`middle`,o.fillStyle=r,o.font=`500 ${e.length<=1?124:e.length<=2?102:78}px ${tp}`,Vf(o,e,256,143.36);let l=new ci(a);return l.colorSpace=k,l.anisotropy=8,l}function pp(e,{roomDepth:t=.28,glowBoost:n=1.05,tintHex:r=`#ffffff`}={}){return new zi({transparent:!1,depthWrite:!0,side:0,uniforms:{uPhoto:{value:e},uRoomDepth:{value:t},uGlowBoost:{value:n},uTint:{value:new q(r)},uTime:{value:0}},vertexShader:`
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vWorldRight;
      varying vec3 vWorldUp;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        // PlaneGeometry local axes: +X = uv.x right, +Y = uv.y up, +Z = outward street normal
        vWorldRight  = normalize(mat3(modelMatrix) * vec3(1.0, 0.0, 0.0));
        vWorldUp     = normalize(mat3(modelMatrix) * vec3(0.0, 1.0, 0.0));
        vWorldNormal = normalize(mat3(modelMatrix) * vec3(0.0, 0.0, 1.0));
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,fragmentShader:`
      uniform sampler2D uPhoto;
      uniform float uRoomDepth;
      uniform float uGlowBoost;
      uniform float uWetReturn;
      ${$f}
      uniform vec3  uTint;
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vWorldRight;
      varying vec3 vWorldUp;

      void main() {
        // Compute physically correct view ray from camera into the recessed shop interior!
        vec3 V = normalize(cameraPosition - vWorldPos);
        float vx = dot(-V, vWorldRight);
        float vy = dot(-V, vWorldUp);
        float vz = max(0.36, dot(V, vWorldNormal));

        // Smooth edge-zeroed depth profile: edges pin cleanly to the real 3D doorway frame
        // while the deep center shifts with unmistakable 3D architectural parallax!
        float edgeX = min(vUv.x, 1.0 - vUv.x);
        float edgeY = min(vUv.y, 1.0 - vUv.y);
        float interiorMask = smoothstep(0.0, 0.24, edgeX) * smoothstep(0.0, 0.22, edgeY);
        float d = uRoomDepth * (0.28 + 0.72 * interiorMask);

        vec2 pOffset = clamp(vec2(vx, vy) * (d / vz), vec2(-0.18, -0.14), vec2(0.18, 0.14));
        // Mild zoom-in margin (0.86..0.92) so oblique parallax rays always sample rich interior pixels!
        vec2 centered = (vUv - 0.5) * 0.86 + 0.5;
        vec2 sampleUv = clamp(centered + pOffset, vec2(0.008), vec2(0.992));

        // WebGL2 SRGB8_ALPHA8 hardware-decodes sRGB -> Linear automatically!
        vec3 col = texture2D(uPhoto, sampleUv).rgb * uTint * uGlowBoost;

        // Subtle physical doorway reveal shadow (lintel overhang + jamb occlusion)
        float lintelAO = mix(0.42, 1.0, smoothstep(0.0, 0.22, 1.0 - vUv.y));
        float jambAO   = mix(0.62, 1.0, smoothstep(0.0, 0.14, edgeX));
        float floorAO  = mix(0.66, 1.0, smoothstep(0.0, 0.10, vUv.y));
        col *= lintelAO * jambAO * floorAO;

        // Gentle oblique glass Fresnel reflection of Kyoto night blue-hour mist
        float grazing = pow(1.0 - clamp(dot(V, vWorldNormal), 0.0, 1.0), 3.6);
        col += vec3(0.018, 0.032, 0.062) * grazing * 0.75;

        // Grazing rays pick up individual windows. A much softer return from
        // the wet threshold warms only the foot of the glass, behind the slats.
        vec3 coach = coachImage(vWorldPos, reflect(-V, normalize(vWorldNormal)), 0.021);
        col += coach * (0.035 + 0.13 * grazing) * jambAO * lintelAO;
        col += vec3(0.060, 0.039, 0.018) * uWetReturn * jambAO
             * (1.0 - smoothstep(0.08, 0.72, vUv.y)) * (0.35 + 0.65 * grazing);

        // Very subtle warm interior candle/lamp breathing (<2.5%, calm & organic)
        col *= 0.985 + 0.015 * sin(uTime * 1.4 + vWorldPos.z * 0.7);

        gl_FragColor = vec4(col, 1.0);
      }
    `})}function mp(e,t=``,n=`#f0dec0`){let r=document.createElement(`canvas`);r.width=512,r.height=192;let i=r.getContext(`2d`);i.clearRect(0,0,512,192),i.textAlign=`center`,i.textBaseline=`middle`,i.fillStyle=n,i.font=`500 ${e.length<=3?66:44}px ${ep}`,Vf(i,e,256,t?84.48:99.84),t&&(i.fillStyle=`rgba(235,225,205,0.72)`,i.font=`400 22px ${np}`,i.fillText(t,256,149.76));let a=new ci(r);return a.colorSpace=k,a}function hp(t=`machiya`,n=1){let r=document.createElement(`canvas`);r.width=512,r.height=512;let i=r.getContext(`2d`);i.fillStyle=t===`machiya`?`#2a2d36`:`#243144`,i.fillRect(0,0,512,512);for(let e=0;e<512;e+=24)i.fillStyle=e%48==0?`rgba(210,226,248,0.035)`:`rgba(0,0,0,0.14)`,i.fillRect(0,e,512,3);if(t===`machiya`)for(let e=0;e<512;e+=18)i.fillStyle=rp(e+n*7)>.5?`rgba(255,236,210,0.025)`:`rgba(0,0,0,0.16)`,i.fillRect(e,0,14,512);let a=document.createElement(`canvas`);a.width=512,a.height=512;let o=a.getContext(`2d`);o.fillStyle=`#000000`,o.fillRect(0,0,512,512);let s=t===`machiya`?3:4,c=(444-26*(s-1))/s;for(let e=0;e<4;e++){let r=28+e*124;i.fillStyle=`#151c28`,i.fillRect(0,r+62+18,512,14),i.fillStyle=`rgba(165,195,235,0.09)`,i.fillRect(0,r+62+16,512,2);for(let a=0;a<s;a++){let s=34+a*(c+26),l=rp(n*53+e*17+a*7);if(l>.66){let e=l>.76,n=i.createLinearGradient(s,r,s,r+62);if(n.addColorStop(0,e?`#c28546`:`#6c92ad`),n.addColorStop(.55,e?`#8a5428`:`#43647d`),n.addColorStop(1,e?`#4e2b14`:`#263c50`),i.fillStyle=n,i.fillRect(s,r,c,62),o.fillStyle=n,o.fillRect(s,r,c,62),i.fillStyle=`#141720`,o.fillStyle=`#000000`,i.fillRect(s+c*.5-2,r,4,62),o.fillRect(s+c*.5-2,r,4,62),i.fillRect(s,r+34.1,c,3),o.fillRect(s,r+34.1,c,3),t===`machiya`)for(let e=s+14;e<s+c;e+=14)i.fillRect(e,r,2.5,62),o.fillRect(e,r,2.5,62);else for(let e=r+6;e<r+32.24;e+=8)i.fillRect(s+2,e,c-4,2.5),o.fillRect(s+2,e,c-4,2.5)}else{let e=i.createLinearGradient(s,r,s+c,r+62);e.addColorStop(0,`#223654`),e.addColorStop(1,`#111c2e`),i.fillStyle=e,i.fillRect(s,r,c,62)}i.strokeStyle=`#0f141e`,i.lineWidth=5,i.strokeRect(s,r,c,62)}}let l=new ci(r);l.colorSpace=k,l.wrapS=l.wrapT=e,l.anisotropy=4;let u=new ci(a);return u.colorSpace=k,u.wrapS=u.wrapT=e,u.anisotropy=4,{map:l,emissiveMap:u}}function gp(){let e=document.createElement(`canvas`);e.width=256,e.height=512;let t=e.getContext(`2d`);t.fillStyle=`#242b36`,t.fillRect(0,0,256,512),t.strokeStyle=`#3c485a`,t.lineWidth=6,t.strokeRect(4,4,248,504);let n=t.createLinearGradient(0,22,0,290);n.addColorStop(0,`#c8e0ea`),n.addColorStop(.55,`#e8f1f5`),n.addColorStop(1,`#a2c2d0`),t.fillStyle=n,t.fillRect(18,22,220,268);let r=[`#2d6d4c`,`#c94032`,`#2f659c`,`#d49a38`,`#447a5e`,`#b85038`];for(let e=0;e<3;e++){let n=46+e*82;for(let i=0;i<6;i++){let a=28+i*34;t.fillStyle=r[(e*6+i)%r.length],t.fillRect(a,n,22,46),t.fillStyle=`rgba(255,255,255,0.38)`,t.fillRect(a+3,n+4,4,38)}t.fillStyle=e===2?`#c74735`:`#2f7ab5`,t.fillRect(22,n+52,212,10)}t.fillStyle=`#121822`,t.fillRect(18,306,220,182),t.fillStyle=`rgba(225,238,244,0.82)`,t.font=`500 22px ${ep}`,t.textAlign=`center`,t.fillText(`珈琲 · 茶 · 水`,128,344),t.fillStyle=`#080b10`,t.fillRect(32,388,192,72);let i=new ci(e);return i.colorSpace=k,i}function _p(){let e=document.createElement(`canvas`);e.width=512,e.height=128;let t=e.getContext(`2d`);t.fillStyle=`#253142`,t.fillRect(0,0,512,128),t.fillStyle=`rgba(210,226,245,0.12)`,t.fillRect(0,8,512,12),t.fillStyle=`#2d6878`,t.fillRect(0,84.48,512,10),t.fillStyle=`#c9a058`,t.fillRect(0,94.48,512,3);for(let e of[{x:16,w:68,door:!1},{x:96,w:46,door:!0},{x:154,w:88,door:!1},{x:254,w:46,door:!0},{x:312,w:88,door:!1},{x:412,w:46,door:!0},{x:466,w:32,door:!1}]){e.door&&(t.strokeStyle=`rgba(8,12,18,0.75)`,t.lineWidth=2,t.strokeRect(e.x,12,e.w,104),t.beginPath(),t.moveTo(e.x+e.w*.5,12),t.lineTo(e.x+e.w*.5,116),t.stroke());let n=e.door?20:22,r=e.door?48:44,i=t.createLinearGradient(e.x,n,e.x,n+r);if(i.addColorStop(0,e.door?`#fff9e9`:`#fff1cf`),i.addColorStop(.55,e.door?`#f8dfb0`:`#eac076`),i.addColorStop(1,`#a87436`),t.fillStyle=i,t.fillRect(e.x+3,n,e.w-6,r),t.fillStyle=`rgba(255,249,228,0.64)`,t.fillRect(e.x+4,n+1,e.w-8,2),e.door&&(t.fillStyle=`#27303b`,t.fillRect(e.x+e.w*.5-1.6,n,3.2,r)),t.fillStyle=`rgba(22,18,20,0.44)`,!e.door){t.fillRect(e.x+6,n+5,e.w-12,2.5);let r=e.x===154||e.x===466?.62:.36;t.beginPath(),t.arc(e.x+e.w*r,n+25,6,0,Math.PI*2),t.fill(),t.fillRect(e.x+e.w*r-7,n+31,14,13)}}t.fillStyle=`#0a0d12`,t.fillRect(262,12,30,7),t.fillStyle=`#f0a648`,t.fillRect(266,14,22,3);let n=new ci(e);return n.colorSpace=k,n}function vp(e,t,n,r=1.1){let i=new X(e,t,n),a=i.attributes.uv,o=[[n,t],[n,t],[e,n],[e,n],[e,t],[e,t]];for(let e=0;e<a.count;e++){let[t,n]=o[Math.floor(e/4)];a.setXY(e,a.getX(e)*(t/r),a.getY(e)*(n/r))}return i}function yp(t,n=`#1a130c`,r=`#8f2c1f`){let i=1024,a=document.createElement(`canvas`);a.width=i,a.height=320;let o=a.getContext(`2d`),s=o.createLinearGradient(0,0,0,320);s.addColorStop(0,`#d9c795`),s.addColorStop(.5,`#e6d7a9`),s.addColorStop(1,`#b59f6c`),o.fillStyle=s,o.fillRect(0,0,i,320);for(let e=0;e<i;e+=4)o.fillStyle=rp(e*3+5)>.5?`rgba(96,70,30,0.16)`:`rgba(255,248,214,0.14)`,o.fillRect(e,0,1.6,320);for(let e=22;e<320;e+=34)o.fillStyle=`rgba(84,58,24,0.20)`,o.fillRect(0,e,i,2);let c=(e,t)=>{o.fillStyle=`#8a6c36`,o.fillRect(0,e,i,t);for(let n=-t;n<i;n+=t)o.strokeStyle=`rgba(245,226,170,0.62)`,o.lineWidth=3,o.beginPath(),o.moveTo(n,e+t),o.lineTo(n+t,e),o.stroke()};c(8,16),c(294,16),o.textAlign=`center`,o.textBaseline=`middle`;for(let e=0;e<3;e++){let a=(e+.5)*(i/3);o.fillStyle=r,o.beginPath(),o.arc(a,160,112,0,Math.PI*2),o.fill(),o.fillStyle=`#f3e7c4`,o.beginPath(),o.arc(a,160,101,0,Math.PI*2),o.fill(),o.fillStyle=n,o.font=`700 158px ${tp}`,o.fillText(t,a,166.4)}let l=new ci(a);return l.colorSpace=k,l.wrapS=e,l.anisotropy=8,l}function bp(e,t=.16){let n=()=>{let e=document.createElement(`canvas`);return e.width=256,e.height=512,e},r=n(),i=n(),a=r.getContext(`2d`),o=i.getContext(`2d`),s=a.createLinearGradient(0,0,256,512);s.addColorStop(0,`#9fb4d2`),s.addColorStop(1,`#5f7797`),a.fillStyle=s,a.fillRect(0,0,256,512),o.fillStyle=`#000`,o.fillRect(0,0,256,512);let c=236/11,l=490/26;for(let n=0;n<26;n++){a.fillStyle=`rgba(10,18,34,0.34)`,a.fillRect(0,14+n*l+l*.74,256,2);for(let r=0;r<11;r++){let i=10+r*c+c*.18,s=14+n*l+l*.14,u=c*.64,d=l*.52,f=rp(e*53+n*17+r*7),p=rp(e*11+Math.floor(n/4)*23+Math.floor(r/3)*41),m=f<t*(p<.45?.25:p<.8?1:2.4),h=m&&rp(e*3+n*29+r)>.55?.5:1;if(a.fillStyle=`#25364f`,a.fillRect(i,s,u,d),!m)continue;let g=rp(e*31+n*5+r*3);o.fillStyle=g<.62?`#f2b765`:g<.86?`#f3e2bd`:`#9fc4d8`,o.globalAlpha=.22+rp(n*3+r*11+e)**1.6*.78,o.fillRect(i,s,u*h,d),o.globalAlpha=1}}a.fillStyle=`rgba(206,224,250,0.80)`,a.fillRect(0,0,3,512),a.fillRect(0,0,256,4),a.fillStyle=`rgba(8,14,26,0.55)`,a.fillRect(252,0,4,512);let u=e=>{let t=new ci(e);return t.colorSpace=k,t.anisotropy=4,t};return{map:u(r),emissiveMap:u(i)}}function xp(){let e=document.createElement(`canvas`);e.width=128,e.height=128;let t=e.getContext(`2d`),n=t.createImageData(128,128);for(let e=0;e<128;e++)for(let t=0;t<128;t++){let r=(t-64)/64,i=(e-64)/64,a=r*r+i*i,o=Math.max(0,1-Math.sqrt(a)),s=(Math.exp(-a*14)*.72+Math.exp(-a*5.2)*.28)*Math.min(1,o*4.5),c=(e*128+t)*4;n.data[c+0]=255,n.data[c+1]=255,n.data[c+2]=255,n.data[c+3]=Math.round(s*255)}t.putImageData(n,0,0);let r=new ci(e);return r.needsUpdate=!0,r}function Sp(e,t,n){let r=new Pn,i=[],a=[];for(let r=0;r<=5;r++){let a=r/5,o=(1-a)**1.58,s=(t+(e-t)*o)*.5,c=a**.78*n+(1-a)**3*(n*.24);i.push(-s,c,-s,s,c,-s,s,c,s,-s,c,s)}for(let e=0;e<5;e++)for(let t=0;t<4;t++){let n=(t+1)%4,r=e*4+t,i=e*4+n,o=(e+1)*4+n,s=(e+1)*4+t;a.push(r,i,o,r,o,s)}return r.setAttribute(`position`,new Sn(i,3)),r.setIndex(a),r.computeVertexNormals(),r}function Cp(e,t,n=null){return new zi({transparent:!0,depthWrite:!0,uniforms:{uTime:{value:0},uFade:{value:1},uReflTex:{value:null},uHasRefl:{value:0},uStoneTex:{value:n},uHasStone:{value:+!!n},uLightPos:{value:e},uLightCol:{value:t}},vertexShader:`
      varying vec3 vWorldPos;
      varying vec4 vClipPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vClipPos = projectionMatrix * viewMatrix * wp;
        gl_Position = vClipPos;
      }
    `,fragmentShader:`
      uniform float     uTime;
      uniform float     uFade;
      uniform sampler2D uReflTex;
      uniform float     uHasRefl;
      uniform sampler2D uStoneTex;
      uniform float     uHasStone;
      uniform vec3      uLightPos[16];
      uniform vec3      uLightCol[16];
      ${$f}
      varying vec3      vWorldPos;
      varying vec4      vClipPos;

      float h21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }
      float n2(vec2 p) {
        vec2 i = floor(p); vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(h21(i), h21(i + vec2(1,0)), f.x),
          mix(h21(i + vec2(0,1)), h21(i + vec2(1,1)), f.x),
          f.y
        );
      }
      float fbm(vec2 p) {
        float v = 0.0, a = 0.5;
        for (int i = 0; i < 4; i++) { v += a * n2(p); p *= 2.04; a *= 0.48; }
        return v;
      }
      float rainRing(vec2 p, float scale, float speed) {
        vec2 cell = floor(p * scale);
        vec2 f = fract(p * scale) - 0.5;
        float rnd = h21(cell);
        float age = fract(uTime * speed + rnd * 7.3);
        float rad = age * 0.45;
        float ring = exp(-pow((length(f) - rad) * 32.0, 2.0));
        return ring * (1.0 - age) * step(0.52, rnd);
      }

      void main() {
        vec2 p = vWorldPos.xz;
        float absX = abs(p.x);
        float distFromCenter = length(p - vec2(0.0, -45.0));

        // Crossing zone: z in [-62, -40]
        float inCrossing = smoothstep(-63.5, -60.5, p.y) * (1.0 - smoothstep(-41.5, -38.5, p.y));

        // Sample REAL photographed Kyoto dark basalt ishidatami flagstones!
        vec2 sUv = p * 0.36;
        vec3 photoStone = vec3(0.025, 0.030, 0.038);
        vec2 stoneSlope = vec2(0.0);
        float mortar = 0.85;
        if (uHasStone > 0.5) {
          vec3 s0 = texture2D(uStoneTex, sUv).rgb;
          // Secondary rotated octave breaks long-distance tiling subtly
          vec3 sFar = texture2D(uStoneTex, vec2(sUv.y * 0.63 + 0.37, -sUv.x * 0.63 + 0.19)).rgb;
          float farMix = smoothstep(22.0, 68.0, length(cameraPosition - vWorldPos)) * 0.35;
          photoStone = mix(s0, sFar, farMix);

          float lumC = dot(s0, vec3(0.299, 0.587, 0.114));
          float lumX = dot(texture2D(uStoneTex, sUv + vec2(0.008, 0.0)).rgb, vec3(0.299, 0.587, 0.114));
          float lumY = dot(texture2D(uStoneTex, sUv + vec2(0.0, 0.008)).rgb, vec3(0.299, 0.587, 0.114));
          stoneSlope = vec2(lumX - lumC, lumY - lumC) * 1.45 * (1.0 - inCrossing);
          // Dark recessed mossy mortar joints detected directly from stone scan luminance!
          mortar = mix(smoothstep(0.012, 0.048, lumC), 0.90 + 0.10 * n2(p * 4.5), inCrossing);
        }

        // Side stormwater drainage channel along curbs (|x| ~ 2.75..3.05) + slotted iron grates!
        float drainStrip = smoothstep(2.68, 2.74, absX) * (1.0 - smoothstep(3.04, 3.10, absX)) * (1.0 - inCrossing);
        float grateSlats = smoothstep(0.30, 0.42, fract(p.y * 7.5));
        vec2 mhPos = vec2(0.45, 7.2);
        float mhD = length(p - mhPos);
        float manhole = (1.0 - smoothstep(0.36, 0.40, mhD)) * (1.0 - inCrossing);
        float mhRing = exp(-pow((mhD - 0.34) * 38.0, 2.0));

        // Irregular gutter-biased standing water puddles (center crown stays darker, drier & ROUGHER!)
        float gutterBias = smoothstep(1.25, 2.75, absX) * (1.0 - smoothstep(2.95, 3.45, absX)) * (1.0 - inCrossing);
        float pNoise = fbm(p * 0.24 + vec2(3.1, 1.7));
        float puddleMask = smoothstep(0.55, 0.77, pNoise + gutterBias * 0.26) * (1.0 - drainStrip * 0.7);
        float stoneRoughness = mix(0.76 - mortar * 0.12, 0.08, puddleMask);
        float wetGloss = mix(0.16, 0.88, puddleMask) * (0.38 + 0.62 * mortar);
        float rings = (rainRing(p, 0.95, 0.95) + rainRing(p + vec2(2.9, 4.1), 1.35, 1.25)) * smoothstep(0.52, 0.86, puddleMask);

        // Night-calibrated moonlit Kyoto basalt stone albedo (wet dark charcoal-indigo, never beige!)
        vec3 asphaltCol = vec3(0.013, 0.017, 0.025) * (0.76 + 0.28 * n2(p * 3.8));
        vec3 stoneNight = photoStone * vec3(0.24, 0.29, 0.38) * (0.58 + 0.42 * mortar);
        vec3 baseStone = mix(stoneNight, asphaltCol, inCrossing);
        baseStone = mix(baseStone, vec3(0.007, 0.010, 0.015) * (0.45 + 0.55 * grateSlats), drainStrip * 0.88);
        baseStone = mix(baseStone, vec3(0.014, 0.018, 0.026) + vec3(0.012) * mhRing, manhole * 0.85);

        // Weathered crosswalk stripes & yellow tactile tenji paving at the crossing (z = -40..-62)
        float cw1 = smoothstep(-44.8, -44.4, p.y) * (1.0 - smoothstep(-40.8, -40.4, p.y));
        float cw2 = smoothstep(-61.2, -60.8, p.y) * (1.0 - smoothstep(-57.2, -56.8, p.y));
        float cwBar = smoothstep(0.16, 0.24, fract(p.x * 0.65)) * (1.0 - smoothstep(0.66, 0.74, fract(p.x * 0.65)));
        float cwMask = max(cw1, cw2) * cwBar * (1.0 - smoothstep(3.0, 3.4, absX));
        float tenji = smoothstep(-39.9, -39.7, p.y) * (1.0 - smoothstep(-39.1, -38.9, p.y)) * (1.0 - smoothstep(2.9, 3.2, absX));
        baseStone = mix(baseStone, vec3(0.13, 0.095, 0.022) * (0.76 + 0.24 * n2(p * 12.0)), tenji * 0.78);
        baseStone = mix(baseStone, vec3(0.10, 0.11, 0.125) * (0.64 + 0.36 * n2(p * 3.8)), cwMask * 0.72);

        // Contact ambient-occlusion shadow along curbs & walls
        float curbAO = 1.0 - smoothstep(2.45, 3.20, absX) * 0.54 * (1.0 - inCrossing);
        baseStone *= curbAO;

        // Physical Schlick Fresnel modulated by roughness + real stone micro-normal catch!
        vec3 V = normalize(cameraPosition - vWorldPos);
        float cosT = clamp(V.y + stoneSlope.y * 0.25, 0.02, 1.0);
        float fresnel = (0.02 + 0.98 * pow(1.0 - cosT, 4.4)) * (1.0 - stoneRoughness * 0.66);
        baseStone += vec3(0.018, 0.032, 0.058) * fresnel * (0.42 + 0.58 * mortar);

        // Broken planar reflection: crisp inside standing puddles, broken along real flagstone ridges!
        vec3 mirrorCol = vec3(0.0);
        if (uHasRefl > 0.5) {
          vec2 screenUv = (vClipPos.xy / max(0.001, vClipPos.w)) * 0.5 + 0.5;
          vec2 slope = stoneSlope * 0.26 + vec2(
            (n2(p * 4.5 + vec2(0.0, uTime * 0.3)) - 0.5) * 0.010,
            (n2(p * 6.5 - vec2(uTime * 0.25, 0.0)) - 0.5) * 0.016
          );
          vec2 uvDist = mix(slope, slope * 0.10, puddleMask) + vec2(rings * 0.009, -rings * 0.015);
          vec2 rUv = clamp(vec2(screenUv.x, 1.0 - screenUv.y) + uvDist, 0.004, 0.996);

          float stretch = mix(0.022, 0.0042, puddleMask);
          vec3 m = texture2D(uReflTex, rUv).rgb * 0.36
                 + texture2D(uReflTex, clamp(rUv + vec2(0.0,  stretch), 0.004, 0.996)).rgb * 0.21
                 + texture2D(uReflTex, clamp(rUv + vec2(0.0, -stretch), 0.004, 0.996)).rgb * 0.21
                 + texture2D(uReflTex, clamp(rUv + vec2(0.0,  stretch * 2.1), 0.004, 0.996)).rgb * 0.11
                 + texture2D(uReflTex, clamp(rUv + vec2(0.0, -stretch * 2.1), 0.004, 0.996)).rgb * 0.11;
          m = m / (vec3(1.0) + m * 0.72);
          mirrorCol = m * wetGloss * (0.20 + 0.64 * fresnel) * curbAO;
        }

        // Warm localized puddle pools & stone diffuse bounce from the 6 authored shops + crossing!
        vec3 lightBounce = vec3(0.0);
        for (int i = 0; i < 16; i++) {
          vec3 lp = uLightPos[i];
          vec3 lc = uLightCol[i];
          vec2 d2 = lp.xz - p;
          float dist2 = dot(d2, d2) + lp.y * lp.y * 0.65 + 3.2;
          float diffusePool = (3.4 / dist2) * (0.48 + 0.52 * mortar);
          float streak = exp(-d2.x * d2.x / (1.8 + lp.y * 0.16) - d2.y * d2.y / (8.5 + lp.y * 0.9));
          lightBounce += lc * (diffusePool * 0.095 + streak * wetGloss * (0.24 + 0.72 * fresnel) * 0.24);
        }
        lightBounce = lightBounce / (vec3(1.0) + lightBounce * 1.15);

        vec3 col = baseStone + mirrorCol * 0.76 + lightBounce * 0.78;
        // A narrow warm catch survives the half-resolution mirror filter.
        // The same cut stone that breaks the reflection distorts the train.
        vec3 reflected = vec3(-V.x, V.y, -V.z);
        reflected.xy += clamp(stoneSlope, -0.2, 0.2) * vec2(0.047, 0.072)
                      + vec2(rings * 0.001, -rings * 0.002);
        vec3 glint = coachImage(vWorldPos, reflected, mix(0.055, 0.012, puddleMask));
        float polish = (0.12 + 0.88 * mortar) * (0.45 + 0.55 * fresnel) * curbAO;
        col += glint * polish * mix(0.13, 0.36, wetGloss) * (1.0 - drainStrip);
        col += vec3(0.24, 0.30, 0.40) * rings * (0.14 + length(mirrorCol + lightBounce) * 0.45);

        // Blue-hour atmospheric distance mist
        float camD = length(cameraPosition - vWorldPos);
        float fogF = 1.0 - exp(-pow(camD * 0.0042, 1.45));
        col = mix(col, vec3(0.011, 0.020, 0.038), clamp(fogF, 0.0, 0.88));

        float edgeFade = 1.0 - smoothstep(130.0, 290.0, distFromCenter);
        float alpha = edgeFade * uFade;
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `})}function wp(){return new zi({transparent:!0,depthWrite:!1,blending:2,uniforms:{uTime:{value:0},uCamPos:{value:new W},uOpacity:{value:.11}},vertexShader:`
      attribute float aEnd;
      attribute float aSpeed;
      uniform float uTime;
      uniform vec3  uCamPos;
      varying float vFade;
      void main() {
        vec3 box = vec3(52.0, 44.0, 76.0);
        vec3 rel = position;
        rel.y -= uTime * aSpeed;
        vec3 wrapped = mod(rel - uCamPos + box * 0.5, box) - box * 0.5 + uCamPos;
        wrapped.y = mod(rel.y, 46.0);
        wrapped += vec3(-0.09, -1.35, 0.03) * aEnd;

        vec4 mv = modelViewMatrix * vec4(wrapped, 1.0);
        float d = -mv.z;
        vFade = smoothstep(2.5, 9.0, d) * (1.0 - smoothstep(28.0, 62.0, d))
              * smoothstep(0.0, 2.0, wrapped.y) * (1.0 - smoothstep(32.0, 44.0, wrapped.y))
              * (1.0 - aEnd * 0.55);
        gl_Position = projectionMatrix * mv;
      }
    `,fragmentShader:`
      uniform float uOpacity;
      varying float vFade;
      void main() {
        if (vFade < 0.01) discard;
        gl_FragColor = vec4(0.72, 0.83, 0.96, vFade * uOpacity);
      }
    `})}function*Tp(){yield[`yakisugiSet`,Kl(`yakisugiCedar`,512,11)],yield[`natCedarSet`,Kl(`naturalCedar`,512,23)],yield[`shikkuiSet`,Kl(`shikkuiPlaster`,512,37)],yield[`greenTileSet`,Kl(`darkCeramicTile`,512,47)],yield[`pharmTileSet`,Kl(`pharmacyTile`,512,59)],yield[`kawaraSet`,Kl(`kawaraTile`,512,71)],yield[`graniteSet`,Kl(`wetGranite`,256,83)],yield[`concreteSet`,Kl(`weatheredConcrete`,512,97)],yield[`shutterSet`,Kl(`shutterSteel`,256,107)],yield[`brassSet`,Kl(`agedBrass`,256,113)],yield[`ironSet`,Kl(`paintedIron`,256,127)],yield[`rainGlass`,ql(256)]}async function Ep(e,t){if(e.aborted)return null;let n={},r=performance.now();for(let[i,a]of Tp()){n[i]=a;for(let e of Object.values(a))t.add(e);if(!globalThis.document?.hidden&&performance.now()-r>=8){if(typeof globalThis.scheduler?.yield==`function`?await globalThis.scheduler.yield():await new Promise(e=>setTimeout(e,0)),e.aborted)return null;r=performance.now()}}return n}function Dp({wordByText:n,wordRows:r,kanjiByChar:i,starRecords:a,prepared:o}){let s=new jt,c=Wf(),l=[],u=[],d=[],f=[],p={geos:new Set,mats:new Set,texs:new Set},m=e=>(p.geos.add(e),ip(e)),h=e=>(p.mats.add(e),e),g=e=>(p.texs.add(e),e);function _(e){let t=[],o=new Set;for(let s of e){if(!s||o.has(s))continue;let e=n.get(s);if(e!=null){o.add(s);let n=r[e];t.push({kind:`w`,id:e,text:n[0],reading:n[1]||``,meaning:String(n[2]||``).split(`,`)[0]})}else if(s.length===1&&i.has(s)){o.add(s);let e=i.get(s),n=a[e];t.push({kind:`k`,id:e,text:n.ch,reading:n.on[0]||n.kun[0]?.replace(/\./g,``)||``,meaning:n.meaning})}}return t}let v=o||Object.fromEntries(Tp()),{yakisugiSet:y,natCedarSet:b,shikkuiSet:x,greenTileSet:S,pharmTileSet:C,kawaraSet:w,graniteSet:T,concreteSet:E,shutterSet:D,brassSet:O,ironSet:A,rainGlass:j}=v;for(let e of Object.values(v))for(let t of Object.values(e))g(t);let M=(e,t={})=>h(new Vi({map:e.map,normalMap:e.normalMap,normalScale:new U(t.normScale??1,t.normScale??1),roughnessMap:e.roughnessMap,aoMap:e.aoMap,aoMapIntensity:t.ao??.85,roughness:t.roughness??1,metalness:t.metalness??.04,color:t.color?new q(t.color):new q(`#ffffff`),envMapIntensity:t.env??1.15,side:t.side??0})),N=M(y,{normScale:1.25,env:1.25,color:`#c4b8ad`}),P=M(b,{normScale:1,env:1.1}),ee=M(x,{normScale:1,env:.95,color:`#9c978d`}),te=M(x,{normScale:.95,color:`#b4ac9e`,env:.95}),ne=M(S,{normScale:1.15,env:1.45,metalness:.08}),F=M(C,{normScale:.9,env:1.35,metalness:.06,color:`#b8c4c0`}),re=M(w,{normScale:1.45,env:1.65,metalness:.16,color:`#c6cfd9`}),ie=M(T,{normScale:1.1,env:1.45,metalness:.05}),ae=M(T,{normScale:.35,env:.5,metalness:0,roughness:.88});ae.roughnessMap=null,ae.color.set(`#ffdaa4`).multiplyScalar(1.5);let oe=M(E,{normScale:1.15,env:1}),I=M(D,{normScale:1.25,env:1.2,metalness:.36}),L=M(O,{normScale:.7,env:1.7,metalness:.78}),R=M(A,{normScale:.85,env:1.3,metalness:.52}),z=M(y,{normScale:.9,color:`#9e8f82`,env:1.05}),se=h(new fr({color:`#03050a`,transparent:!0,opacity:.56,depthWrite:!1}));$l(N,`mat-yakisugi-cedar.jpg`,{repeatX:1.4,repeatY:1.4,normStrength:3,roughBase:.74,roughRange:.24,trackTex:g}),$l(z,`mat-yakisugi-cedar.jpg`,{repeatX:1.6,repeatY:1.6,normStrength:2.6,roughBase:.72,roughRange:.22,trackTex:g}),$l(ee,`mat-shikkui-plaster.jpg`,{repeatX:1.2,repeatY:1.2,normStrength:2,roughBase:.86,roughRange:.14,trackTex:g}),$l(te,`mat-shikkui-plaster.jpg`,{repeatX:1.2,repeatY:1.2,normStrength:1.9,roughBase:.84,roughRange:.14,trackTex:g}),$l(re,`mat-kawara-tiles.jpg`,{repeatX:2.2,repeatY:1.6,normStrength:3.8,roughBase:.52,roughRange:.28,trackTex:g});let ce={soba:`shop-soba-interior.jpg`,bookshop:`shop-bookshop-interior.jpg`,tea:`shop-tea-interior.jpg`,kissaten:`shop-kissaten-interior.jpg`,izakaya:`shop-izakaya-interior.jpg`,pharmacy:`shop-pharmacy-interior.jpg`},B={};for(let[e,n]of Object.entries(ce))B[e]=Ql(n,{wrap:t,srgb:!0,trackTex:g});let le=Ql(`mat-wet-ishidatami.jpg`,{wrap:e,srgb:!0,trackTex:g}),ue=[],de=h(new Hi({color:new q(`#33455e`),specularIntensity:.1,normalMap:j.normalMap,normalScale:new U(.28,.28),roughnessMap:j.roughnessMap,roughness:.46,metalness:.04,transparent:!0,opacity:.15,clearcoat:0,envMapIntensity:1.85,depthWrite:!1})),fe=h(new Vi({color:new q(`#2a1417`),roughness:.88,metalness:.02,envMapIntensity:.85})),pe=g(xp()),V=new ya(`#6994c9`,`#5a3a22`,1.45);s.add(V);let me=new Ia(`#8eb4e4`,1.15);me.position.set(-22,42,28),s.add(me);let he=new Ia(`#4f73a6`,.48);he.position.set(16,18,-55),s.add(he);let ge=Array.from({length:16},()=>new W(0,-100,0)),_e=Array.from({length:16},()=>new q(0,0,0)),ve=0;function ye(e,t,n,r){ve>=15||(ge[ve].set(e,t,n),_e[ve].set(r),ve++)}let be=[],xe=[],Se=[],Ce=[],we=[],Te=[],Ee=new rt,De=new W,Oe=new Fe,ke=new W,Ae=new pt;function je(e,t,n,r,i,a,o,s=0,c=0,l=0){De.set(t,n,r),Ae.set(s,c,l),Oe.setFromEuler(Ae),ke.set(i,a,o),Ee.compose(De,Oe,ke),e.push(Ee.clone())}let Me=m(new Oi([new U(.08,-.32),new U(.16,-.26),new U(.21,-.12),new U(.22,0),new U(.21,.12),new U(.16,.26),new U(.08,.32)],18));function Ne(e,t,n,r,i,a=null,o=`#d5b45f`,s=.14){if(!e)return null;let c={...e,mesh:t,halo:a,baseHaloColor:o,baseHaloOpacity:s,pos:n.clone(),radius:r,archetype:i};return t.userData.signTarget=c,l.push(c),u.push(t),c}let Pe=e=>new Vi({map:e,roughness:.7,metalness:.04,emissiveMap:e,emissive:new q(`#ffe2b4`),emissiveIntensity:.62});function H(e,t,n,r,i,a,o=.28){let c=-e,l=Math.hypot(a+.18,a*Math.tan(o)),u=new Y(m(new X(l,.11,i+.12)),re);u.position.set(t+a*.46*c,n+.12,r),u.rotation.z=e*o,s.add(u);let d=t+c*a,f=n-a*Math.tan(o)*.45,p=new Y(m(new pi(.055,.055,i+.12,8)),R);p.rotation.x=Math.PI*.5,p.position.set(d,f-.02,r),s.add(p);let h=Math.max(5,Math.floor(i/.44));for(let s=0;s<h;s++){let l=r-i*.46+s/Math.max(1,h-1)*(i*.92);je(be,t+a*.44*c,n-.02,l,a*.98,.11,.085,0,0,e*o)}let g=Math.max(8,Math.floor(i/.3));for(let e=0;e<g;e++){let t=r-i*.48+e/Math.max(1,g-1)*(i*.96);je(xe,d-c*.04,f+.06,t,.12,.11,.11,0,0,Math.PI*.5)}let _=new Y(m(new ki(i,.48)),se);_.position.set(t+c*.02,n-.24,r),_.rotation.y=e>0?-Math.PI*.5:Math.PI*.5,s.add(_)}function Ie(e,t,n,r){let{side:i,zCenter:a,interiorArchetype:o,lightTempHex:c,lightIntensity:l}=e,u=o===`pharmacy`,d=.58,f=t+i*.37,p=t+i*.62,g=h(new Vi({color:new q(u?`#3a4642`:`#1d1510`),roughness:.85,metalness:.04})),_=B[o]||B.soba,v=(e,t)=>{let n=m(new ki(d,r+.08)),i=n.attributes.uv;for(let n=0;n<i.count;n++)i.setXY(n,e+i.getX(n)*(t-e),.08+i.getY(n)*.84);return n},y=h(new fr({map:_,color:new q(u?`#7f8c88`:`#8c7a62`)})),b=i>0?v(.8,.97):v(.2,.03),x=new Y(b,y);x.position.set(f,.16+r*.5,a-n*.5),s.add(x);let S=new Y(b,g);S.position.set(f,.16+r*.5,a+n*.5),S.rotation.y=Math.PI,s.add(S);let C=new Y(m(new ki(d,n+.06)),g);C.position.set(f,.16+r,a),C.rotation.x=Math.PI*.5,s.add(C);let w=B[o]||B.soba,T=h(pp(w,{roomDepth:o===`bookshop`||o===`kissaten`?.3:.25,glowBoost:u?.68:o===`tea`?.78:o===`bookshop`?.96:.92,tintHex:u?`#dce8e4`:o===`tea`?`#f4e8d4`:`#fff2dc`}));ue.push(T);let E=new Y(m(new ki(n+.08,r+.06)),T);if(E.position.set(p,.16+r*.5,a),E.rotation.y=i>0?-Math.PI*.5:Math.PI*.5,s.add(E),T.userData.pane=E.position,l>0){let e=new Na(c,l*.8,13.5,1.65);e.position.set(t-i*.95,.16+r*.8,a),s.add(e),ye(t-i*.35,1.85,a,c)}}function Le(e){let{side:t,zCenter:n,frontageM:r,depthM:i,groundH:a,upperH:o,setbackX:l,eaveProj:u,facadeMaterialSet:p,interiorArchetype:v}=e,y=t*l,b=-t,x=a+o,S=N,C=ee,w=z;p===`naturalCedar-shikkui`?(S=P,C=te,w=P):p===`timber-creamPlaster`?(S=z,C=te,w=z):p===`greenTile-creamPlaster`?(S=ne,C=te,w=L):p===`yakisugi-wood`?(S=N,C=N,w=z):p===`pharmacyTile`?(S=F,C=F,w=R):p===`shutter-plaster`&&(S=oe,C=ee,w=R),c.addBox(y,y+t*(i+.2),0,x+1.1,n-r*.5,n+r*.5,e.id);let T=new Y(m(vp(.85,.17,r+.04)),ae);T.position.set(y+b*.1,.085,n),s.add(T);let E=.58,D=r-E*2,O=a-.52,A=m(new X(.68,a,E));for(let e of[-1,1]){let i=new Y(A,S);i.position.set(y+t*.34,a*.5,n+e*(r*.5-E*.5)),s.add(i);let o=new Y(m(new X(.16,a,.16)),w);o.position.set(y+b*.03,a*.5,n+e*(r*.5-.1)),s.add(o)}let j=new Y(m(new X(.68,.42,D+.08)),S);j.position.set(y+t*.34,a-.21,n),s.add(j);let M=Math.max(2.5,i-e.interiorDepth-.2),ie=new Y(m(new X(M,a,r)),S);ie.position.set(y+t*(e.interiorDepth+.15+M*.5),a*.5,n),s.add(ie),d.push(ie);let se=new Y(m(new X(i,o,r-.04)),C);se.position.set(y+t*(i*.5+.08),a+o*.5,n),s.add(se),d.push(se);let ce=r>5.2?3:2,B=(r-1.2)/ce-.26,le=o*.52;for(let i=0;i<ce;i++){let c=n-(r-1.2)*.5+(i+.5)*((r-1.2)/ce),l=a+o*.52,u=rp(e.weatherSeed*17+i*13)>.44,d=document.createElement(`canvas`);d.width=128,d.height=128;let f=d.getContext(`2d`);if(u){let e=f.createRadialGradient(64,72,10,64,64,86);e.addColorStop(0,`#d89b52`),e.addColorStop(.6,`#7a4b24`),e.addColorStop(1,`#2a1a10`),f.fillStyle=e,f.fillRect(0,0,128,128),f.fillStyle=`rgba(18,12,8,0.28)`,f.fillRect(0,0,26,128),f.fillRect(104,0,24,128)}else{let e=f.createLinearGradient(0,0,0,128);e.addColorStop(0,`#16243a`),e.addColorStop(1,`#0b1220`),f.fillStyle=e,f.fillRect(0,0,128,128)}f.fillStyle=`#120e0b`;for(let e=0;e<=128;e+=32)f.fillRect(e-2,0,4,128);for(let e=0;e<=128;e+=32)f.fillRect(0,e-2,128,4);f.strokeStyle=`#0d0a08`,f.lineWidth=8,f.strokeRect(0,0,128,128);let p=g(new ci(d));p.colorSpace=k;let _=h(new Vi({map:p,emissiveMap:u?p:null,emissive:u?new q(`#d49048`):new q(`#000000`),emissiveIntensity:u?.58:0,roughness:.34,metalness:.08})),x=new Y(m(new X(.1,le,B)),_);x.position.set(y+t*.06,l,c),s.add(x);let S=new Y(m(new X(.24,.09,B+.18)),w);if(S.position.set(y+b*.04,l-le*.5-.04,c),s.add(S),v===`soba`||v===`tea`||v===`izakaya`){let e=Math.max(4,Math.floor(B/.16));for(let t=0;t<e;t++){let n=c-B*.46+t/Math.max(1,e-1)*(B*.92);je(Se,y+b*.02,l,n,.05,le,.035)}}}if(v===`kissaten`){let e=new Y(m(new X(u,.12,r-.2)),fe);e.position.set(y+u*.46*b,a+.04,n),e.rotation.z=t*.36,s.add(e);for(let e of[-1,1]){let t=new Y(m(new X(u,.04,.04)),L);t.position.set(y+u*.46*b,a-.16,n+r*.46*e),s.add(t)}}else if(v===`pharmacy`){let e=new Y(m(new X(u,.16,r)),R);e.position.set(y+u*.45*b,a+.02,n),s.add(e)}else H(t,y,a,n,r,u,.28);if(v!==`pharmacy`){let e=new Y(m(new X(i*.62,.22,r+.16)),re);e.position.set(y+i*.24*t,x+.72,n),e.rotation.z=t*.34,s.add(e),H(t,y,x,n,r,.62,.3)}else{let e=new Y(m(new X(i+.12,.45,r+.08)),oe);e.position.set(y+i*.5*t,x+.22,n),s.add(e)}if(v===`closed`){let e=new Y(m(new X(.14,O,D)),I);e.position.set(y+t*.18,.16+O*.5,n),s.add(e);let i=new Y(m(new X(.06,.04,D*.92)),h(new fr({color:`#e89844`})));i.position.set(y+t*.12,.19,n),s.add(i),je(we,y+b*.08,1.55,n+r*.42,.14,.32,.22);let a=new jt,o=m(new ji(.32,.025,6,16));for(let e of[-.52,.52]){let t=new Y(o,R);t.rotation.y=Math.PI*.5,t.position.set(0,.34,e),a.add(t)}let c=new Y(m(new X(.05,.05,1.02)),R);c.position.set(0,.6,0),a.add(c);let l=new Y(m(new X(.46,.04,.04)),R);l.position.set(0,.94,.44),a.add(l),a.position.set(y+b*.38,.16,n-.8),a.rotation.y=.08,s.add(a)}else{Ie(e,y,D,O);let i=y+t*.16,a=new Y(m(new ki(D,O)),de);a.position.set(i,.16+O*.5,n),a.rotation.y=t>0?-Math.PI*.5:Math.PI*.5,s.add(a);let o=new Y(m(new X(.1,.06,D)),w);o.position.set(i,.19,n),s.add(o);let c=new Y(m(new X(.08,O,.07)),w);if(c.position.set(i,.16+O*.5,n+.35),s.add(c),v===`bookshop`||v===`kissaten`||v===`tea`){let e=new Y(m(new pi(.018,.018,.38,8)),L);e.position.set(i+b*.05,1.12,n+.18),s.add(e)}if(v===`soba`||v===`izakaya`){let e=n-D*.48,t=n+D*.06,r=Math.floor((t-e)/.12);for(let t=0;t<=r;t++){let n=e+t*.12;je(Se,i+b*.04,.16+O*.5,n,.055,O,.042)}let a=new Y(m(new X(.08,.55,t-e)),S);a.position.set(i+b*.02,.16+.275,(e+t)*.5),s.add(a)}if(v===`tea`){for(let e=0;e<11;e++){let t=.16+O-.1-e*.065,r=new Y(m(new X(.03,.032,D*.62)),P);r.position.set(i+b*.06,t,n-D*.16),s.add(r)}let e=new Y(m(new X(.32,.08,D*.64)),P);e.position.set(y+b*.1,.88,n-D*.16),s.add(e)}if(v===`izakaya`){let e=.29,t=.5,i=m(new pi(e*.96,e,t,22,1,!0)),a=m(new fi(e*.93,20)),o=h(new Vi({color:`#a98a5a`,roughness:.82})),c=y+b*.36,l=n-r*.44,u=_([`酒`,`名物`])[0];[[`酒`,.22,0,0,.2],[`祝`,0,2*e,0,-.2],[`酒`,.11,e,t,0]].forEach(([e,t,n,r,d],f)=>{let p=g(yp(e,`#1a130c`,f===1?`#27456b`:`#8f2c1f`)),m=h(new Vi({map:p,color:`#9a7f56`,roughness:.96})),_=new Y(i,m);_.position.set(c+b*t,.42000000000000004+r,l+n),_.rotation.y=Math.PI/3+d,s.add(_);let v=new Y(a,o);v.rotation.x=-Math.PI*.5,v.position.set(c+b*t,.67+r-.015,l+n),s.add(v),u&&Ne(u,_,_.position,.34,`barrel`)})}}je(Ce,y+b*.06,x*.5,n+r*.48,.085,x,.085),je(we,y+b*.07,1.85,n-r*.46,.13,.28,.2),n<5&&rp(e.weatherSeed*19)>.45&&je(Te,y+b*.2,a+.52,n-r*.34,.28,.44,.64);let ue=_(e.fallbackWords||[])[0]||null;if(v===`soba`||v===`tea`||v===`izakaya`){let i=e.norenText||(v===`soba`?`蕎麦`:v===`tea`?`陶器`:`酒場`),o=g(fp(i,{clothTop:v===`tea`?`#2c4239`:v===`izakaya`?`#3d1c1c`:`#112240`,clothBot:v===`tea`?`#3a5449`:v===`izakaya`?`#522524`:`#1a325a`})),c=v===`tea`?1.65:1.95,l=.92,u=h(new Vi({map:o,transparent:!0,alphaTest:.25,side:2,roughness:.9})),d=new Y(m(new ki(c,l)),u),p=y+b*.28,x=a-.78,S=n+D*.24;d.position.set(p,x,S),d.rotation.y=t>0?-Math.PI*.5:Math.PI*.5,s.add(d);let C=new Y(m(new pi(.025,.025,c+.24,6)),P);if(C.rotation.x=Math.PI*.5,C.position.set(p,x+l*.5+.02,S),s.add(C),Ne(ue,d,new W(p,x,S),1.35,`noren`),e.subPlaqueText){let t=g(sp(e.subPlaqueText,``,{darkWood:!0})),i=new Y(m(new X(.36,.96,.07)),[z,z,z,z,z,z]),a=h(Pe(t));i.material=[z,z,z,z,a,a];let o=y+b*.24,c=v===`soba`?1.34:1.72,l=v===`izakaya`?n+r*.47:n-r*.42;i.position.set(o,c,l),s.add(i);let u=_([e.subPlaqueText])[0];u&&Ne(u,i,new W(o,c,l),.95,`kanban`)}if((v===`izakaya`?e.lanternTexts||[`酒`,`味`]:v===`soba`?[`蕎麦`]:[]).forEach((t,i)=>{let o=v===`izakaya`&&i===0,c=g(dp(t,o?`#bf3822`:`#cf7828`,o?`#f08642`:`#f0be64`)),l=new Y(Me,h(new fr({map:c}))),u=y+b*.62,d=a-.58,p=n-r*.26+i*.72;l.position.set(u,d,p),l.rotation.y=Math.PI*.5,s.add(l);let x=new Y(m(new pi(.012,.012,.42,5)),R);x.position.set(u,d+.44,p),s.add(x);let S=o?`#eb6c38`:`#e6a84c`,C=new ar(h(new Gn({map:pe,color:new q(S),transparent:!0,opacity:.24,blending:2,depthWrite:!1})));C.position.set(u+b*.08,d,p),C.scale.set(1.8,1.8,1),s.add(C);let w=Ne(_([t,...e.fallbackWords||[]])[0]||ue,l,new W(u,d,p),.75,`lantern`,C,S,.24);f.push({mesh:l,cord:x,halo:C,targetObj:w,phase:rp(e.weatherSeed+i*13)*Math.PI*2,baseX:u})}),e.glassDecalText){let r=g(mp(e.glassDecalText,``,`#ebd9b4`)),i=new Y(m(new ki(1.5,.52)),h(new fr({map:r,transparent:!0,opacity:.85,depthWrite:!1})));i.position.set(y+t*.14,1.38,n-D*.16),i.rotation.y=t>0?-Math.PI*.5:Math.PI*.5,s.add(i)}}else if(v===`bookshop`){let i=g(sp(e.subPlaqueText||`古書店`,`こしょてん`,{darkWood:!0})),o=h(Pe(i)),c=new Y(m(new X(.48,1.32,.1)),[z,z,z,z,o,o]),l=y+b*.4,u=a+.68,d=n+r*.34;c.position.set(l,u,d),s.add(c);for(let e of[-.4,.4]){let t=new Y(m(new X(.26,.05,.05)),R);t.position.set(y+b*.11,u+e,d),s.add(t)}Ne(ue,c,new W(l,u,d),1.1,`kanban`);let f=g(mp(e.glassDecalText,e.hoursText,`#f0dec2`)),p=new Y(m(new ki(1.75,.66)),h(new fr({map:f,transparent:!0,opacity:.9,depthWrite:!1})));p.position.set(y+t*.14,1.88,n-.1),p.rotation.y=t>0?-Math.PI*.5:Math.PI*.5,s.add(p)}else if(v===`kissaten`){let i=g(lp(e.fasciaText||`純喫茶`,{bgCore:`#1d362c`,bgEdge:`#0d1915`,fgHex:`#ead7b2`,accentHex:`#b48d4e`,sub:`珈琲 · 軽食`})),o=h(new fr({map:i})),c=new Y(m(new X(.18,.54,2.25)),[R,t>0?o:R,R,R,R,R]);t<0&&(c.material[0]=o),c.position.set(y+b*.12,a+.42,n),s.add(c);let l=g(up(e.enamelText||`喫茶`,`きっさ`,{bgTop:`#1c3329`,bgBot:`#0d1a15`,fgHex:`#ecd8b0`,accentHex:`#a87d42`})),u=h(new fr({map:l})),d=new Y(m(new X(.44,1.16,.12)),[R,R,R,R,u,u]),f=y+b*.42,p=a+.92,v=n+r*.36;d.position.set(f,p,v),s.add(d);for(let e of[-.36,.36]){let t=new Y(m(new X(.4,.05,.05)),R);t.position.set(y+b*.19,p+e,v),s.add(t)}let x=new ar(h(new Gn({map:pe,color:new q(`#dfa658`),transparent:!0,opacity:.14,blending:2,depthWrite:!1})));x.position.set(f+b*.06,p,v),x.scale.set(2,2.4,1),s.add(x),Ne(ue,d,new W(f,p,v),1.15,`kanban`,x,`#dfa658`,.14),Ne(_([`喫茶`,`紅茶`])[0]||ue,c,new W(y+b*.12,a+.42,n),1.35,`kanban`);let S=g(mp(`喫茶`,`音楽と珈琲`,`#e8d2a8`)),C=new Y(m(new ki(1.22,.5)),h(new fr({map:S,transparent:!0,opacity:.84,depthWrite:!1})));C.position.set(y+t*.14,1.82,n-.65),C.rotation.y=t>0?-Math.PI*.5:Math.PI*.5,s.add(C)}else if(v===`pharmacy`){let i=g(lp(e.fasciaText||`山本薬局`,{bgCore:`#18372e`,bgEdge:`#0d201b`,fgHex:`#dcece6`,accentHex:`#4da385`,sub:`処方箋受付`})),o=h(new fr({map:i})),c=new Y(m(new X(.16,.52,2.75)),[R,t>0?o:R,R,R,R,R]);c.position.set(y+b*.5,a+.3,n),s.add(c);let l=g(up(`薬局`,`やっきょく`,{bgTop:`#1b3d33`,bgBot:`#0f251f`,fgHex:`#ddeee8`,pharmacyCross:!0})),u=h(new fr({map:l})),d=new Y(m(new X(.48,1.36,.14)),[R,R,R,R,u,u]),f=y+b*.48,p=a+1.12,_=n+r*.36;d.position.set(f,p,_),s.add(d);for(let e of[-.42,.42]){let t=new Y(m(new X(.44,.055,.055)),R);t.position.set(y+b*.22,p+e,_),s.add(t)}let v=new ar(h(new Gn({map:pe,color:new q(`#6db8a0`),transparent:!0,opacity:.13,blending:2,depthWrite:!1})));v.position.set(f+b*.06,p,_),v.scale.set(2,2.6,1),s.add(v),Ne(ue,d,new W(f,p,_),1.25,`kanban`,v,`#6db8a0`,.13)}}for(let e of ap)Le(e);let Re=[hp(`machiya`,11),hp(`urban`,23),hp(`machiya`,37),hp(`urban`,49)];for(let e of Re)g(e.map),g(e.emissiveMap);let ze=[{repeatX:1,repeatY:1,offsetX:0,offsetY:0,tint:`#c8d0dc`,emTint:`#f5c07a`,emInt:1.05},{repeatX:1.2,repeatY:1,offsetX:.33,offsetY:0,tint:`#b6c2d2`,emTint:`#eab470`,emInt:.92},{repeatX:1,repeatY:1.2,offsetX:.66,offsetY:.14,tint:`#c0c6cf`,emTint:`#f2ba72`,emInt:.98},{repeatX:1.4,repeatY:1.1,offsetX:.18,offsetY:.06,tint:`#aebcd0`,emTint:`#e2ae6c`,emInt:.85}].map((e,t)=>{let n=Re[t%Re.length],r=h(new Vi({map:n.map,emissiveMap:n.emissiveMap,emissive:new q(e.emTint),emissiveIntensity:e.emInt,color:new q(e.tint),roughness:.8,metalness:.06,envMapIntensity:1.05}));return eu(r,`kyoto-secondary-facade.jpg`,{repeatX:e.repeatX,repeatY:e.repeatY,offsetX:e.offsetX,offsetY:e.offsetY,emissiveBoost:1.15,trackTex:g}),r}),G=[`soba`,`tea`,`bookshop`,`kissaten`,`izakaya`];op.forEach((e,t)=>{let n=e.side*(3.65+(rp(t*17)-.5)*.35),r=-e.side,i=8.4+rp(t*23)*3,a=e.storeys*2.85+.6,o=ze[t%ze.length],l=new Y(m(new X(i,a,e.frontageM-.12)),[e.side<0?o:oe,e.side>0?o:oe,re,oe,o,o]);l.position.set(n+e.side*(i*.5),a*.5,e.zCenter),s.add(l),d.push(l),c.addBox(n,n+e.side*i,0,a+.8,e.zCenter-e.frontageM*.5,e.zCenter+e.frontageM*.5,e.id);let u=new Y(m(vp(.65,.16,e.frontageM)),ae);if(u.position.set(n+r*.06,.08,e.zCenter),s.add(u),H(e.side,n,2.85,e.zCenter,e.frontageM,.68,.26),e.style===`machiya`){let t=new Y(m(new X(i*.94,.24,e.frontageM+.14)),re);if(t.position.set(n+e.side*(i*.48),a+.34,e.zCenter),t.rotation.z=e.side*.16,s.add(t),e.type===`sento`){let t=new Y(m(new pi(.42,.62,11.5,10)),oe);t.position.set(n+e.side*(i*.78),a+4.8,e.zCenter),s.add(t)}}else{let t=new Y(m(new X(i+.1,.42,e.frontageM)),oe);t.position.set(n+e.side*(i*.5),a+.21,e.zCenter),s.add(t)}let f=B[G[t%G.length]],p=h(pp(f,{roomDepth:.2,glowBoost:.62,tintHex:e.temp}));ue.push(p);let v=new Y(m(new ki(e.frontageM*.66,1.85)),p);v.position.set(n+r*.02,1.25,e.zCenter),v.rotation.y=e.side>0?-Math.PI*.5:Math.PI*.5,s.add(v),p.userData.pane=v.position;let y=Math.max(5,Math.floor(e.frontageM*.66/.24));for(let t=0;t<=y;t++){let i=e.zCenter-e.frontageM*.33+t/y*(e.frontageM*.66);je(Se,n+r*.045,1.25,i,.045,1.88,.036)}let b=_([e.mainWord])[0];if(b&&e.zCenter<18){let i=t%3!=2,o=g(i?cp(b.text,b.reading,{coreHex:e.style===`machiya`?`#f0be6e`:`#d8c5a0`,midHex:e.style===`machiya`?`#b06d30`:`#7b684b`,edgeHex:`#331c0d`,accentHex:e.type===`ryokan`?`#9c2c1e`:`#2a5178`}):sp(b.text,b.reading,{darkWood:!0})),c=h(i?new fr({map:o}):Pe(o)),l=new Y(m(new X(.46,i?1.28:1.24,.14)),[z,z,z,z,c,c]),u=n+r*.44,d=Math.min(a-1,3.45+t%3*.72),f=e.zCenter+(t%2==0?.6:-.6);l.position.set(u,d,f),s.add(l);for(let e of[-.38,.38]){let t=new Y(m(new X(.42,.045,.045)),R);t.position.set(n+r*.2,d+e,f),s.add(t)}let p=i?new ar(h(new Gn({map:pe,color:new q(e.temp),transparent:!0,opacity:.14,blending:2,depthWrite:!1}))):null;p&&(p.position.set(u+r*.06,d,f),p.scale.set(2,2.6,1),s.add(p)),Ne(b,l,new W(u,d,f),1.3,`kanban`,p,e.temp,.14),e.zCenter>-38&&e.zCenter<16&&ye(u,d,f,e.temp)}je(Ce,n+r*.06,a*.5,e.zCenter+e.frontageM*.46,.08,a,.08)});function Be(e,t,n){if(!n.length)return;let r=new Pr(m(e),t,n.length);for(let e=0;e<n.length;e++)r.setMatrixAt(e,n[e]);r.instanceMatrix.needsUpdate=!0,s.add(r)}Be(new X(1,1,1),z,be),Be(new pi(.5,.5,1,8),re,xe),Be(new X(1,1,1),z,Se),Be(new pi(.5,.5,1,6),R,Ce),Be(new X(1,1,1),R,we),Be(new X(1,1,1),oe,Te);let Ve=m(vp(.46,.16,66)),He=m(vp(.46,.16,46));for(let e of[-1,1]){let t=new Y(Ve,ae);t.position.set(e*3.34,.08,-6),s.add(t);let n=new Y(He,ae);n.position.set(e*3.34,.08,-86),s.add(n)}let Ue=h(new fr({map:g(gp())})),We=_([`茶`,`紅茶`,`水`])[0],Ge=new Y(m(new X(.76,1.88,1.18)),[Ue,R,R,R,R,R]);Ge.position.set(-3.24,1.02,-16.8),s.add(Ge);let K=new ar(h(new Gn({map:pe,color:new q(`#8ec8dc`),transparent:!0,opacity:.16,blending:2,depthWrite:!1})));K.position.set(-2.75,1.22,-16.8),K.scale.set(2.8,3,1),s.add(K),Ne(We,Ge,new W(-3.24,1.1,-16.8),1.15,`vending`,K,`#8ec8dc`,.16),ye(-2.6,1.3,-16.8,`#80c6dc`);let Ke=[[-3.18,17],[3.18,-5.2],[-3.18,-16.2],[3.18,-32.8],[-3.18,-66],[3.18,-82]],qe=m(new pi(.1,.15,9.8,8)),Je=m(new X(1.55,.09,.09)),Ye=m(new pi(.24,.24,.78,10));for(let[e,t]of Ke){let n=new Y(qe,R);n.position.set(e,4.9,t),s.add(n);let r=new Y(Je,R);r.position.set(e,8.6,t),s.add(r);let i=new Y(Je,R);i.position.set(e,7.7,t),s.add(i);let a=new Y(Ye,oe);a.position.set(e-Math.sign(e)*.34,7.1,t),s.add(a)}let Xe=[];function Ze(e,t,n,r,i,a,o=.72){for(let s=0;s<14;s++){let c=s/14,l=(s+1)/14;Xe.push(e+(r-e)*c,t+(i-t)*c-Math.sin(c*Math.PI)*o,n+(a-n)*c,e+(r-e)*l,t+(i-t)*l-Math.sin(l*Math.PI)*o,n+(a-n)*l)}}for(let e=0;e<Ke.length-1;e++){let[t,n]=Ke[e],[r,i]=Ke[e+1];Math.abs(n-i)>38||(Ze(t,8.6,n,r,8.6,i,.78),Ze(t,7.7,n,r,7.7,i,.65))}for(let e of[12,2.5,-10,-24])Ze(-3.55,6.4,e,3.55,6.2,e-1.5,.52);let $e=m(new Pn);$e.setAttribute(`position`,new Sn(Xe,3)),s.add(new $r($e,h(new Vr({color:`#101824`,transparent:!0,opacity:.84}))));let et=[],tt=h(new Vi({color:`#1b2028`,roughness:.4}));for(let[e,t]of[[-5.6,-43.5],[5.6,-61.5]]){let n=new Y(m(new pi(.08,.11,5.8,8)),R);n.position.set(e,2.9,t),s.add(n);let r=new Y(m(new X(2.1,.09,.09)),R);r.position.set(e-+Math.sign(e),5.5,t),s.add(r);let i=e-Math.sign(e)*1.55,a=new Y(m(new X(1.06,.34,.28)),R);a.position.set(i,5.5,t),s.add(a);let o=h(new fr({color:`#39b890`})),c=h(new fr({color:`#2b2416`})),l=h(new fr({color:`#2b1616`})),u=[o,c,l];[-.31,0,.31].forEach((e,n)=>{let r=new Y(m(new pi(.11,.11,.14,12,1,!0)),tt);r.rotation.x=Math.PI*.5,r.position.set(i+e,5.5,t+.18),s.add(r);let a=new Y(m(new fi(.088,12)),u[n]);a.position.set(i+e,5.5,t+.155),s.add(a)}),et.push({green:o,amber:c,red:l}),ye(i,5.2,t,`#38b48c`)}for(let e of[{x:-16.5,z:-69.5,w:12.5,h:12.2,d:9.6,matIdx:0},{x:-29.5,z:-68,w:12,h:15.8,d:10.4,matIdx:2},{x:16.8,z:-69.2,w:12.2,h:13.5,d:9.8,matIdx:1},{x:30.2,z:-67.8,w:13,h:16.4,d:10.6,matIdx:3},{x:-22,z:-36.5,w:12,h:11.4,d:9.2,matIdx:3},{x:22,z:-36.2,w:12,h:12.8,d:9.2,matIdx:0}]){let t=ze[e.matIdx%ze.length],n=new Y(m(new X(e.w,e.h,e.d)),[t,t,re,oe,t,t]);n.position.set(e.x,e.h*.5,e.z),s.add(n),c.addCenteredBox(e.x,e.h*.5,e.z,e.w,e.h+.6,e.d,`crossing-flank`);let r=new Y(m(new X(e.w+.5,.24,1.1)),re);r.position.set(e.x,3,e.z+e.d*.5+.35),r.rotation.x=.24,s.add(r)}let nt=12.2;c.addCenteredBox(0,12.6,-78,190,3,4.9,`viaduct`);for(let e of[-9.5,9.5,-34,34])c.addCenteredBox(e,5.6499999999999995,-78,2.2,nt,2.8,`viaduct-pier`);let it=new Y(m(new X(190,1.75,4.4)),oe);it.position.set(0,nt,-78),s.add(it);let at=new Y(m(new X(190,.28,4.7)),R);at.position.set(0,11.28,-78),s.add(at);let ot=new Y(m(new X(190,.72,.22)),oe);ot.position.set(0,13.44,-75.85),s.add(ot);let st=new Y(m(new X(190,.08,.08)),R);st.position.set(0,13.979999999999999,-75.85),s.add(st);for(let e of[-9.5,9.5,-34,34]){let t=new Y(m(new X(1.85,11.299999999999999,2.4)),oe);t.position.set(e,5.6499999999999995,-78),s.add(t);let n=new Y(m(new X(2.6,.75,3.2)),oe);n.position.set(e,10.95,-78),s.add(n)}let ct=m(new X(.24,5.2,.24));for(let e of[-32,-12,12,32]){let t=new Y(ct,R);t.position.set(e,15.6,-76.1),s.add(t);let n=new Y(m(new X(.18,.18,4.2)),R);n.position.set(e,17.799999999999997,-78),s.add(n)}let lt=new Y(m(new X(180,.05,.05)),R);lt.position.set(0,17.35,-78),s.add(lt);let ut=new jt,dt=g(_p()),ft=h(new fr({map:dt})),mt=h(new Vi({color:`#243042`,roughness:.45,metalness:.42})),ht=[mt,mt,mt,mt,ft,ft],gt=m(new X(Gf.length,Gf.height,Gf.depth)),_t=m(new X(2.2,.52,2.1)),vt=m(new X(3.2,.36,1.55));for(let e=-Gf.halfCount;e<=Gf.halfCount;e++){let t=e*Gf.pitch,n=new Y(gt,ht);n.position.set(t,0,0),ut.add(n);for(let e of[-3.8,3.8]){let n=new Y(_t,R);n.position.set(t+e,-1.62,0),ut.add(n)}let r=new Y(vt,R);r.position.set(t,1.64,0),ut.add(r)}let yt=new ar(h(new Gn({map:pe,color:new q(`#ffdfa0`),transparent:!0,opacity:.48,blending:2,depthWrite:!1})));yt.position.set(31.6,-.35,1),yt.scale.set(4.5,2.6,1),ut.add(yt);let bt=new ar(h(new Gn({map:pe,color:new q(`#d83e30`),transparent:!0,opacity:.42,blending:2,depthWrite:!1})));bt.position.set(-31.6,-.35,1),bt.scale.set(3.2,2,1),ut.add(bt);let xt=new Na(Pl.tempTrain,12,26,1.6);xt.position.set(0,qf,Gf.depth*.5),ut.add(xt),ut.position.set(-80,15.049999999999999,-78),s.add(ut);let St=_([`電車`,`駅`,`旅行`])[0],Ct=null;St&&(Ct={...St,mesh:ut.children[0],pos:new W(0,15.049999999999999,-78),radius:10,archetype:`train`},ut.children.forEach(e=>{e.isMesh&&(e.userData.signTarget=Ct,u.push(e))}),l.push(Ct));let wt=-78+Gf.depth*.5,Tt=ut.position.y+qf,Et=new Qe(0,Tt,wt,0),Dt={uCoach:{value:Et},uCoachMap:{value:dt}},Ot=[];for(let e of l){if(e.archetype!==`kanban`)continue;let t=e.mesh.material,n=Array.isArray(t)?t[4]:t;n?.map&&n.color&&n!==t[2]&&Ot.push(Qf(n,e.pos.x,e.pos.z,wt))}for(let e of ue){Object.assign(e.uniforms,Dt);let t=e.userData.pane,{sampleX:n,strength:r}=Zf(t.x,t.z,wt);e.uniforms.uWetReturn={value:0},Ot.push((t,i)=>{e.uniforms.uWetReturn.value=Xf(t,n)*r*i})}let kt=new jt,At=h(new Vi({color:new q(`#b83c2c`),roughness:.56,metalness:.06,envMapIntensity:1.15}));for(let e of[-3.2,3.2]){let t=new Y(m(new pi(.28,.36,7.6,12)),At);t.position.set(e,3.8,0),kt.add(t);let n=new Y(m(new pi(.42,.46,.9,12)),ie);n.position.set(e,.45,0),kt.add(n)}let Mt=new Y(m(new X(9.2,.52,.78)),z);Mt.position.set(0,7.75,0),kt.add(Mt);let Nt=new Y(m(new X(8.4,.42,.6)),At);Nt.position.set(0,7.28,0),kt.add(Nt);let Pt=new Y(m(new X(7.9,.36,.44)),At);Pt.position.set(0,5.95,0),kt.add(Pt);let Ft=_([`神社`,`伝統`,`文化`])[0],It=g(sp(Ft?.text||`神社`,`じんじゃ`,{darkWood:!0})),Lt=new Y(m(new X(.86,1.38,.18)),[z,z,z,z,h(new Vi({map:It,roughness:.6})),z]);Lt.position.set(0,6.65,.24),kt.add(Lt);for(let e of[-4.4,4.4]){let t=new Y(m(new X(.55,2.4,.55)),ie);t.position.set(e,1.2,.7),kt.add(t);let n=new ar(h(new Gn({map:pe,color:new q(`#f2a854`),transparent:!0,opacity:.3,blending:2,depthWrite:!1})));n.position.set(e,2.55,.7),n.scale.set(3.2,3.2,1),kt.add(n)}let Rt=new Na(`#e87c44`,6.5,16,1.7);Rt.position.set(0,4.8,1.2),kt.add(Rt),kt.position.set(-7.6,0,-94),kt.rotation.y=.24,s.add(kt),Ft&&Ne(Ft,Lt,new W(-7.6,6.65,-93.6),3.6,`shrine`);let zt=[],Bt=[],Vt=[],Ht=new q(`#ebb05c`),Ut=new q(`#e5dfd0`),Wt=new q(`#d2624c`),Gt=new q(`#5faab2`);{let e=19.5,t=-148,n=h(new Vi({color:`#1b2c44`,roughness:.78,metalness:.05})),r=h(new Vi({color:`#2b405c`,roughness:.62,metalness:.14})),i=h(new fr({color:`#9a6838`}));for(let a=0;a<5;a++){let o=12.6-a*1.5,c=4.6,l=10+a*6.4,u=new Y(m(new X(o*.56,c,o*.56)),n);u.position.set(e,l,t),s.add(u);let d=new Y(m(new X(o*.64,.36,o*.64)),i);d.position.set(e,l+c*.36,t),s.add(d);let f=new Y(m(Sp(o*1.24,o*.44,2.7)),r);f.position.set(e,l+c*.44,t),s.add(f),zt.push(e,l+.8,t+o*.34),Bt.push(Ht.r,Ht.g,Ht.b),Vt.push(5.2-a*.4)}let a=new Y(m(new pi(.12,.32,11.5,8)),r);a.position.set(e,47,t),s.add(a)}let Kt=bp(5,.2),qt=bp(17,.19);for(let e of[Kt,qt])g(e.map),g(e.emissiveMap);let Jt=h(new Vi({color:`#2b4468`,roughness:.78,metalness:.08,envMapIntensity:.9,map:Kt.map,emissiveMap:Kt.emissiveMap,emissive:new q(`#ffffff`),emissiveIntensity:.62})),Yt=h(new Vi({color:`#34527c`,roughness:.85,metalness:.05,envMapIntensity:.8,map:qt.map,emissiveMap:qt.emissiveMap,emissive:new q(`#ffffff`),emissiveIntensity:.58})),Xt=h(new Vi({color:`#22395a`,roughness:.82,metalness:.06,envMapIntensity:.8})),Zt=h(new Vi({color:`#253954`,roughness:.66,metalness:.12})),Qt=[];for(let e=0;e<110;e++){let t=e/110*Math.PI*2+rp(e*11)*.07,n=e<38?0:e<76?1:2,r=n===0?34+rp(e*19)*58:n===1?95+rp(e*23)*105:205+rp(e*29)*145,i=Math.cos(t)*r,a=Math.sin(t)*r-55;if(Math.abs(i)<15&&a>-115&&a<36||a>-65&&a<-38&&Math.abs(i)<62)continue;let o=9+rp(e*31)*(n===2?22:13),c=9+rp(e*37)*(n===2?18:11),l=n===0?10+rp(e*41)*18:n===1?18+rp(e*43)**1.2*34:26+rp(e*47)**1.25*58,u;u=n===0?ze[e%ze.length]:n===1&&rp(e*53)>.22?ze[(e+2)%ze.length]:n===2?Yt:Jt;let d=u===Jt||u===Yt,f=new Y(m(new X(o,l,c)),d?[u,u,Xt,Xt,u,u]:u);if(f.position.set(i,l*.5,a),s.add(f),Qt.push([i-o*.5-1,i+o*.5+1,l+4,a-c*.5,a+c*.5]),l<24){let e=new Y(m(new mi(Math.max(o,c)*.72,4.2,4)),Zt);e.rotation.y=Math.PI*.25,e.position.set(i,l+2.1,a),s.add(e)}else{let t=o*.46,n=3.2+rp(e*59)*4.5,r=new Y(m(new X(t,n,c*.46)),Xt);if(r.position.set(i+(rp(e*61)-.5)*o*.24,l+n*.5,a),s.add(r),rp(e*67)>.45){let e=new Y(m(new pi(1.1,1.1,2.4,8)),Xt);e.position.set(i-o*.22,l+1.2,a+c*.15),s.add(e)}if(l>48){let e=new Y(m(new pi(.1,.22,10.5,5)),Xt);e.position.set(i,l+n+5.2,a),s.add(e),zt.push(i,l+n+10.6,a),Bt.push(.92,.28,.22),Vt.push(4)}}let p=5+Math.floor(rp(e*71)*9);for(let t=0;t<p;t++){let n=t%4,r=n===0?o*.51:n===1?-o*.51:(rp(e*73+t)-.5)*o*.84,s=n===2?c*.51:n===3?-c*.51:(rp(e*79+t)-.5)*c*.84;zt.push(i+r,4+rp(e*83+t)*(l-6),a+s);let u=rp(e*89+t),d=u<.62?Ht:u<.82?Ut:u<.92?Wt:Gt;Bt.push(d.r,d.g,d.b),Vt.push(1.8+rp(e*97+t)*2.6)}}for(let e of[{R:920,baseH:48,amp1:28,amp2:16,seedOff:1.3,colTop:`#132846`,colBot:`#040a16`},{R:1160,baseH:74,amp1:38,amp2:22,seedOff:4.7,colTop:`#1c375c`,colBot:`#071326`}]){let t=[],n=[],r=[],i=new q(e.colTop),a=new q(e.colBot);for(let o=0;o<=192;o++){let s=o/192*Math.PI*2,c=Math.cos(s)*e.R,l=Math.sin(s)*e.R-55,u=1-Math.abs(Math.sin(s*2.5+e.seedOff)),d=1-Math.abs(Math.cos(s*6+e.seedOff*2.1)),f=Math.sin(s*14+e.seedOff*3.7)*.5+.5,p=Math.cos(s*29+e.seedOff)*.5+.5,m=e.baseH+u**1.45*e.amp1+d**1.7*e.amp2+f*9.5+p*3.8;if(t.push(c,-18,l,c,m,l),n.push(a.r,a.g,a.b,i.r,i.g,i.b),o<192){let e=o*2,t=o*2+1,n=(o+1)*2,i=(o+1)*2+1;r.push(e,i,t,e,n,i)}}let o=m(new Pn);o.setAttribute(`position`,new Sn(t,3)),o.setAttribute(`color`,new Sn(n,3)),o.setIndex(r),s.add(new Y(o,h(new fr({vertexColors:!0,side:0}))))}for(let e=0;e<900;e++){let t=rp(e*13+7)*Math.PI*2,n=24+rp(e*17+3)**.72*340,r=Math.cos(t)*n,i=Math.sin(t)*n-55;if(Math.abs(r)<10&&i>-112&&i<34)continue;zt.push(r,1.5+rp(e*23)*8.5,i);let a=rp(e*31),o=a<.64?Ht:a<.82?Ut:a<.92?Wt:Gt;Bt.push(o.r,o.g,o.b),Vt.push(1.7+rp(e*37)*2.8)}let $t=m(new Pn);$t.setAttribute(`position`,new Sn(zt,3)),$t.setAttribute(`aColor`,new Sn(Bt,3)),$t.setAttribute(`aSize`,new Sn(Vt,1));let en=h(new zi({transparent:!0,depthWrite:!1,blending:2,uniforms:{uPixelRatio:{value:Math.min(window.devicePixelRatio||1,2)},uFade:{value:1}},vertexShader:`
      attribute vec3 aColor;
      attribute float aSize;
      uniform float uPixelRatio;
      varying vec3 vColor;
      varying float vFade;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float d = -mv.z;
        if (d < 4.0) { gl_Position = vec4(2.0); gl_PointSize = 0.0; vFade = 0.0; return; }
        vColor = aColor;
        vFade = (1.0 - smoothstep(640.0, 1250.0, d)) * smoothstep(6.0, 24.0, d);
        gl_PointSize = clamp(aSize * uPixelRatio * (185.0 / d), 1.4, 15.0);
        gl_Position = projectionMatrix * mv;
      }
    `,fragmentShader:`
      uniform float uFade;
      varying vec3 vColor;
      varying float vFade;
      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv);
        if (d > 0.5) discard;
        float disc = (1.0 - smoothstep(0.24, 0.50, d)) * 0.52 + exp(-d * d * 20.0) * 0.68;
        gl_FragColor = vec4(vColor, disc * vFade * uFade * 0.85);
      }
    `}));s.add(new ai($t,en));let tn=h(Cp(ge,_e,le));Object.assign(tn.uniforms,Dt);let nn=new Y(m(new ki(760,760)),tn);nn.rotation.x=-Math.PI*.5,nn.position.set(0,0,-55),s.add(nn);let rn=[],an=[[-3.1,1.8,13.4,`#e6a65c`],[-3,1.6,.5,`#e8964a`],[3,1.5,-9.6,`#b8cadc`],[-2.8,1.6,-20.6,`#b6cadc`]];for(let e=0;e<an.length;e++){let[t,n,r,i]=an[e],a=new ar(h(new Gn({map:pe,color:new q(i),transparent:!0,opacity:.055,blending:2,depthWrite:!1})));a.position.set(t,n,r),a.scale.set(2.4,2.2,1),s.add(a),rn.push({sp:a,baseY:n,baseX:t,speed:.35+e*.08,phase:e*1.7})}let on=1200,sn=new Float32Array(on*6),cn=new Float32Array(on*2),ln=new Float32Array(on*2);for(let e=0;e<on;e++){let t=(Math.random()-.5)*52,n=Math.random()*46,r=(Math.random()-.5)*76,i=34+Math.random()*18;sn[e*6+0]=t,sn[e*6+1]=n,sn[e*6+2]=r,sn[e*6+3]=t,sn[e*6+4]=n,sn[e*6+5]=r,cn[e*2+0]=0,cn[e*2+1]=1,ln[e*2+0]=i,ln[e*2+1]=i}let un=m(new Pn);un.setAttribute(`position`,new yn(sn,3)),un.setAttribute(`aEnd`,new yn(cn,1)),un.setAttribute(`aSpeed`,new yn(ln,1));let dn=h(wp()),fn=new $r(un,dn);fn.frustumCulled=!1,s.add(fn),s.traverse(e=>{e!==nn&&e!==fn&&e.layers.enable(1)});function pn(e,t=null){for(let n of l){if(!n.halo)continue;let r=[...n.text].filter(e=>/[\u4e00-\u9faf]/.test(e));if(!r.length)continue;let i=r.filter(t=>e.has(t)).length,a=t?r.some(e=>t.has(e)):!1;i===r.length?(n.halo.material.color.set(Pl.kinpakuGold),n.halo.material.opacity=n.archetype===`lantern`?.3:.22,n.masteryState=`owned`):a?(n.halo.material.color.set(Pl.lanternAmber),n.halo.material.opacity=n.archetype===`lantern`?.26:.18,n.masteryState=`fragile`):(n.halo.material.color.set(n.baseHaloColor||Pl.kinpakuGold),n.halo.material.opacity=n.baseHaloOpacity??.14,n.masteryState=`unseen`)}}let mn=!1;function hn(e,t,n,r,i,a=!1){let o=(1-r*.96)*(1-i*.88);tn.uniforms.uTime.value=a?0:e,tn.uniforms.uFade.value=o;for(let t=0;t<ue.length;t++)ue[t].uniforms.uTime.value=a?0:e;en.uniforms.uFade.value=(1-r*.92)*(1-i*.85),s.visible=r<.96;for(let t of f){let n=a?0:Math.sin(e*1.15+t.phase)*.05;t.mesh.rotation.z=n,t.mesh.position.x=t.baseX+n*.35,t.cord.position.x=t.baseX+n*.18,t.halo.position.x=t.mesh.position.x,t.targetObj&&(t.targetObj.pos.x=t.mesh.position.x)}for(let t of l)t.masteryState===`fragile`&&t.halo&&(t.halo.material.opacity=(t.baseHaloOpacity||.14)*(.68+.48*(.5+.5*Math.sin(e*3.1))));let c=Jf(e,a);ut.position.x=c,mn=Math.abs(c)<34,Ct&&(Ct.pos.x=c);let u=Math.max(0,1-Math.max(r,i))*Math.max(0,Math.min(1,(74-Math.abs(c))/8));Et.set(c,Tt,wt,u),xt.position.x=Yf(-c);let d=Xf(c,0)*u;xt.intensity=12*d,ge[15].set(c+xt.position.x,Tt,wt),_e[15].copy(xt.color).multiplyScalar(d);for(let e of Ot)e(c,u);let p=e*.14%1,m=p<.6,h=!m&&p<.72,g=!m&&!h;for(let e of et)e.green.color.set(m?`#39b890`:`#122420`),e.amber.color.set(h?`#d99a3c`:`#241d12`),e.red.color.set(g?`#c84232`:`#261414`);let _=Math.max(0,1-Math.max(0,n.y-26)/38)*o;for(let t of rn)t.sp.position.y=t.baseY+(a?.6:e*t.speed)%2.4,t.sp.position.x=t.baseX+(a?0:Math.sin(e*.45+t.phase)*.22),t.sp.material.opacity=.048*_;let v=a?0:Math.max(0,1-Math.max(0,n.y-28)/36)*o;dn.uniforms.uTime.value=e,dn.uniforms.uCamPos.value.copy(n),dn.uniforms.uOpacity.value=.105*v,fn.visible=v>.008}function gn(){for(let e of p.geos)e.dispose();for(let e of p.mats)e.dispose();for(let e of p.texs)e.dispose();p.geos.clear(),p.mats.clear(),p.texs.clear()}return{group:s,colliders:c,streetMesh:nn,streetMat:tn,signTargets:l,signMeshes:u,occluderMeshes:d,skyline:Qt,poles:Ke,cityBokehMat:en,updateSignMastery:pn,isTrainCrossing:()=>mn,update:hn,dispose:gn}}function Op(){let e=null,t=!1,n=!1,r=!1,i=null,a=null,o=null,s=null,c=null,l=null,u=0,d=0,f=[146.83,155.56,196,220,261.63,293.66,311.13,392,440];function p(e,t=3){let n=Math.floor(e.sampleRate*t),r=e.createBuffer(2,n,e.sampleRate);for(let e=0;e<2;e++){let t=r.getChannelData(e),i=0,a=0,o=0;for(let e=0;e<n;e++){let n=Math.random()*2-1;i=.997*i+n*.029,a=.985*a+n*.032,o=.95*o+n*.048,t[e]=(i+a+o+n*.14)*.45}}return r}function m(){if(e||r)return;let t=window.AudioContext||window.webkitAudioContext;if(!t)return;e=new t,i=e.createGain(),i.gain.value=1e-4,i.connect(e.destination);let n=p(e,4),u=e.createBufferSource();u.buffer=n,u.loop=!0,o=e.createBiquadFilter(),o.type=`bandpass`,o.frequency.value=1650,o.Q.value=.55,a=e.createGain(),a.gain.value=.22,u.connect(o),o.connect(a),a.connect(i),u.start();let d=e.createBufferSource();d.buffer=n,d.loop=!0,c=e.createBiquadFilter(),c.type=`lowpass`,c.frequency.value=340,c.Q.value=1.6,s=e.createGain(),s.gain.value=.04,d.connect(c),c.connect(s),s.connect(i),d.start(),l=e.createGain(),l.gain.value=.001;let f=e.createBiquadFilter();f.type=`lowpass`,f.frequency.value=620,l.connect(f),f.connect(i);for(let t of[146.83,220,293.66]){let n=e.createOscillator();n.type=`sine`,n.frequency.value=t;let r=e.createGain();r.gain.value=t<160?.045:.022,n.connect(r),r.connect(l),n.start()}}function h(a){return!r&&(t=!!a,t?(m(),!n&&e?.state===`suspended`&&e.resume().catch(()=>{}),i&&e&&(i.gain.cancelScheduledValues(e.currentTime),i.gain.setTargetAtTime(.32,e.currentTime,.35))):i&&e&&(i.gain.cancelScheduledValues(e.currentTime),i.gain.setTargetAtTime(1e-4,e.currentTime,.25)),t)}function g(i){n!==!!i&&(n=!!i,e&&!r&&(n&&e.state===`running`?e.suspend().catch(()=>{}):!n&&t&&e.state===`suspended`&&e.resume().catch(()=>{})))}function _(){if(!t||n||!e||!i)return;let r=e.currentTime;for(let t of[{f:146.8,g:.06,d:5.5},{f:294.2,g:.025,d:3.6},{f:416.5,g:.012,d:2.2}]){let n=e.createOscillator(),a=e.createGain();n.type=`sine`,n.frequency.setValueAtTime(t.f,r),a.gain.setValueAtTime(1e-4,r),a.gain.exponentialRampToValueAtTime(t.g,r+.04),a.gain.exponentialRampToValueAtTime(1e-4,r+t.d),n.connect(a),a.connect(i),n.start(r),n.stop(r+t.d+.1)}}function v(r=0,a=!1){if(!t||n||!e||!i)return;let o=e.currentTime,s=Math.abs(Math.floor(r))%f.length,c=f[s]*(a?2:1),l=e.createOscillator(),u=e.createGain();l.type=`sine`,l.frequency.setValueAtTime(c,o),u.gain.setValueAtTime(1e-4,o),u.gain.exponentialRampToValueAtTime(a?.055:.038,o+.015),u.gain.exponentialRampToValueAtTime(1e-4,o+1.35),l.connect(u),u.connect(i),l.start(o),l.stop(o+1.4)}function y(r=1){if(!t||n||!e||!i||r<.08)return;let a=e.currentTime,o=e.createOscillator(),s=e.createGain();o.type=`triangle`,o.frequency.setValueAtTime(64,a),o.frequency.linearRampToValueAtTime(52,a+3.2),s.gain.setValueAtTime(1e-4,a),s.gain.linearRampToValueAtTime(.045*r,a+1.2),s.gain.exponentialRampToValueAtTime(1e-4,a+3.4),o.connect(s),s.connect(i),o.start(a),o.stop(a+3.5)}function b(r,i,c){if(!t||n||!e)return;let f=e.currentTime,p=Math.max(0,1-Math.max(0,r-22)/72)*(1-i*.85),m=Math.max(0,1-Math.abs(r-78)/78)*(1-i*.7),h=Math.min(1,Math.max(0,(r-95)/120)+i*.7);a.gain.setTargetAtTime(.24*p+.015,f,.25),o.frequency.setTargetAtTime(1150+p*950,f,.25),s.gain.setTargetAtTime(.03+m*.14,f,.3),l.gain.setTargetAtTime(.002+h*.42,f,.4),r<65&&f-u>26&&(u=f,_()),c&&r<110&&f-d>12&&(d=f,y(Math.max(.2,1-r/110)))}function x(){r=!0,t=!1,e&&=(e.close().catch(()=>{}),null)}return{isEnabled:()=>t,toggle:()=>h(!t),setEnabled:h,setPaused:g,update:b,playChime:v,destroy:x}}function kp({wrap:e,say:t,paused:n,request:r}){let i=null;function a(){let e=i;i=null,e&&(e.note?.remove(),clearTimeout(e.timer),e.session&&!e.session.ended&&e.session.stop())}function o(o,s,c){let l=e.ownerDocument;if(o?.isTrusted!==!0||o.type!==`click`||o.defaultPrevented||!s?.isConnected||!e.contains(s)||!s.contains(o.target)||!s.getClientRects().length||s.disabled||l.hidden||n()||s.closest(`[inert], [hidden], .is-hidden, [aria-hidden="true"]`))return;let u=i?.button===s&&i.session&&!i.session.ended;if(a(),u)return;let d=i={button:s,note:null,timer:0,session:null},f=(e=``)=>{if(i!==d||!s.isConnected||(clearTimeout(d.timer),d.note?.remove(),!e))return;let n=s.closest(`.fw-centre-actions`)||s.closest(`#living-sentence-bar`);if(!n)return;let r=d.note=l.createElement(`span`);r.className=`sky-voice-note`,r.dataset.japaneseLookup=`off`,r.dataset.earOwn=``,r.setAttribute(`role`,`status`),n.appendChild(r),r.textContent=e===`reader`?t(`Article playback has priority.`,`記事の朗読を優先しています。`):e===`play`?t(`Couldn’t play the recording. Tap to retry.`,`録音を再生できませんでした。もう一度お試しください。`):t(`No recording saved on this device.`,`この端末に録音がありません。`),d.timer=setTimeout(()=>{i===d&&r.remove()},4400)};if(!c?.text||typeof r!=`function`)f(`missing`);else try{let e=r({event:o,button:s,...c,feedback:f});if(i!==d){e&&!e.ended&&e.stop();return}d.session=e,!e&&!d.note&&f(`missing`)}catch{f(`play`)}}function s(e){return!!(i&&e?.contains(i.button)&&(i.session&&!i.session.ended||i.note?.isConnected))}return{listen:o,retire:a,holding:s}}var Ap=Math.PI*2,jp=Math.PI*(3-Math.sqrt(5)),Mp=(e,t,n)=>e<t?t:e>n?n:e;function Np(e){let t=Math.sin(e*127.1+311.7)*43758.5453;return t-Math.floor(t)}function Pp({realms:e,constellations:t,stars:n,wordsOf:r,kanjiRows:i,wordRows:a,parts:o,soundSeries:s,soundByKanji:c,kanaWords:l,grammarList:u,familyTitles:d,wordByText:f,knownKanjiSet:p,fragileKanjiSet:m,skyOrigin:h}){let g=new Float32Array(t.length);for(let e=0;e<n.length;e++)g[n[e][0]]+=r[e]?.length||0;let _=n.map((e,t)=>({ki:t,score:(r[t]?.length||0)+(p.has(i[t]?.[0])?16:0)})).sort((e,t)=>t.score-e.score),v=new Set(_.slice(0,360).map(e=>e.ki)),y=[{x:-395,y:245,z:-38},{x:-245,y:365,z:-128},{x:-52,y:418,z:-72},{x:175,y:398,z:-26},{x:388,y:318,z:-112},{x:296,y:205,z:-48},{x:24,y:238,z:-158},{x:-252,y:192,z:-86}],b=e.map((t,n)=>{let r=y[n%y.length],i=n/e.length*Ap+.35;return{...t,color:new q(Fl[n%Fl.length]),angle:i,center:new W(r.x,r.y,r.z)}}),x=Array.from({length:e.length},()=>[]);for(let e of t)(x[e.realm]||x[0]).push(e);let S=Array(t.length),C=new Map,w=new Set,T=[{dx:-52,dy:26,dz:24},{dx:54,dy:14,dz:-22},{dx:-4,dy:-46,dz:12}];for(let e=0;e<x.length;e++){let t=x[e];t.sort((e,t)=>g[t.i]+t.n*6-(g[e.i]+e.n*6));let n=b[e],r=b[(e+1)%b.length].center.clone().sub(n.center).normalize(),i=t.length;t.forEach((t,a)=>{let o=a<3;o&&w.add(t.i);let s,c,l;if(o){let t=T[a],r=e*.42-.8,i=t.dx*Math.cos(r)-t.dy*Math.sin(r),o=t.dx*Math.sin(r)+t.dy*Math.cos(r);s=Mp(n.center.x+i,-490,490),c=Mp(n.center.y+o,152,495),l=n.center.z+t.dz}else{let o=a-3,u=Math.max(1,i-3),d=(o+.5)/u,f=o*jp+e*1.15,p=54+Math.sqrt(d)*112,m=(Np(t.i*17+5)-.35)*95;s=Mp(n.center.x+r.x*m+Math.cos(f)*p*1.18,-530,530),c=Mp(n.center.y+r.y*m*.65+Math.sin(f)*p*.72,148,510),l=Mp(n.center.z+(Np(t.i*29+7)-.5)*150,-270,85)}let u=d.get(t.i),f=u?.sign||t.key,p=u?.carry||t.key,m=u?.rd||t.nameJa||``,h={...t,displaySign:f,carryForm:p,nameJa:m,rankInArm:a,isMajor:o,center:new W(s,c,l),realmColor:n.color,radius3D:o?Mp(22+Math.sqrt(t.n)*3.1,24,46):Mp(14+Math.sqrt(t.n)*2.4,14,32)};S[t.i]=h,C.set(t.key,t.i),p!==t.key&&C.set(p,t.i)})}let E=new W;for(let e=0;e<5;e++)for(let e=0;e<S.length;e++){let t=S[e];for(let n=e+1;n<S.length;n++){let e=S[n];E.subVectors(t.center,e.center);let r=t.isMajor&&e.isMajor?78:t.isMajor||e.isMajor?44:28,i=E.lengthSq();if(i<r*r){let n=Math.sqrt(i)||.01,a=(r-n)*.34;E.divideScalar(n);let o=t.isMajor&&!e.isMajor?.14:.5,s=e.isMajor&&!t.isMajor?.14:.5;t.center.addScaledVector(E,a*o),e.center.addScaledVector(E,-a*s),t.center.y=Mp(t.center.y,148,505),e.center.y=Mp(e.center.y,148,505)}}}let D={x:h.x+12,y:h.y+15,z:h.z+304},O=e=>e.radius3D*(e.isMajor?.86:.62);for(let e=0;e<60;e++){let e=!1;for(let t=0;t<S.length;t++){let n=S[t],r=D.z-n.center.z;if(!(r<60))for(let i=t+1;i<S.length;i++){let t=S[i],a=D.z-t.center.z;if(a<60)continue;let o=(n.center.x-D.x)/r-(t.center.x-D.x)/a,s=(n.center.y-D.y)/r-(t.center.y-D.y)/a,c=O(n)/r+O(t)/a,l=Math.hypot(o,s);if(l>=c)continue;e=!0;let u=l>1e-5?o/l:1,d=l>1e-5?s/l:0,f=(c-l)*.5,p=n.isMajor===t.isMajor?.5:n.isMajor?.2:.8;n.center.x=Mp(n.center.x+u*f*r*p,-560,560),n.center.y=Mp(n.center.y+d*f*r*p,148,520),t.center.x=Mp(t.center.x-u*f*a*(1-p),-560,560),t.center.y=Mp(t.center.y-d*f*a*(1-p),148,520)}}if(!e)break}let k=new Map,A=[];s.forEach((e,t)=>{let n=t%10,r=Math.floor(t/10),i=h.x+(n-4.5)*68,a=h.y+(Math.floor(s.length/10)*.5-r)*44,c=h.z-Math.abs(n-4.5)*14+(Np(t*17)-.5)*18,l=new W(i,Mp(a,150,480),c);k.set(t,l),A.push({idx:t,pos:l,ch:o[e[0]]?.[0]||``,reading:e[1]||``,count:(e[2]||[]).length})});let j=n.map((e,t)=>{let[n,a,o,s,,l]=e,u=S[n]||S[0],d=i[t]||[`?`,``,[],[],0,[],-1,``,-1,0],f=d[0],g=r[t]||[],_=p.has(f)?1:m.has(f)?.5:0,y=+!!v.has(t),b=o-u.at[0],x=s-u.at[1],C=Np(t*3+1)-.5,w=Np(t*3+2)-.5,T=Np(t*3+5)-.5,E=u.isMajor?11.4:7.8,D=.28+Math.sin(u.center.x*.0065)*.42,O=a===0?0:C*34,A=a===0?0:w*18,j=new W(u.center.x+b*E+Math.cos(D)*O-Math.sin(D)*A+(a===0?C*1.8:0),u.center.y+x*E+Math.sin(D)*O+Math.cos(D)*A+(a===0?w*1.8:0),u.center.z+T*(a===0?16:38)),M=c.get(t),N=Array.isArray(M)&&M.length?M[0]:null,P;if(N!=null&&k.has(N)){let e=k.get(N),n=Np(t*5+1)*Ap,r=(Np(t*5+2)-.5)*Math.PI,i=6+Np(t*5+3)*18;P=new W(e.x+Math.cos(n)*Math.cos(r)*i,e.y+Math.sin(r)*i*.72,e.z+Math.sin(n)*Math.cos(r)*i)}else P=j.clone();let ee=1-Mp(Math.log1p(g.length)/Math.log1p(90),0,1),te=Np(t*7+1)*Ap,ne=24+Np(t*7+2)**.65*(120+ee*185),F=new W(h.x+Math.cos(te)*ne,h.y+Math.sin(te)*ne*.58,h.z+(_>=.75?40-Np(t)*32:-10-ee*320)),re=Mp(Math.log1p(g.length)/Math.log1p(55),0,1)*.56,ie=a===0?1.76+Math.min(l||1,1.3)*.44+re:1.04+Math.min(l||.8,1.1)*.3+re*.55;return{ki:t,ch:f,meaning:d[1]||``,on:d[2]||[],kun:d[3]||[],strokes:d[4]||0,parts:d[5]||[],soundPart:d[6]??-1,soundReading:d[7]||``,radPart:d[8]??-1,constIdx:n,role:a,pos:j.clone(),posGalaxy:j,posSound:P,posDepth:F,posZone:j.clone(),targetPos:j,baseScale:ie,isKnown:+(_>=.75),masteryStage:_,isFoundational:y,words:g}}),M=Array.from({length:S.length},()=>[]);for(let e of j)(M[e.constIdx]||M[0]).push(e);for(let e of S)e.n=M[e.i]?.length||e.n;let N=new W;for(let e of M)if(!(e.length<2)){for(let t=0;t<4;t++)for(let t=0;t<e.length;t++){let n=e[t];for(let r=t+1;r<e.length;r++){let t=e[r];N.subVectors(n.posGalaxy,t.posGalaxy);let i=n.role===0&&t.role===0?5.8:8.2,a=N.lengthSq();if(a<i*i){let e=Math.sqrt(a)||.01,r=(i-e)*.36;N.divideScalar(e);let o=n.role===0?.25:.55,s=t.role===0?.25:.55;n.posGalaxy.addScaledVector(N,r*o),t.posGalaxy.addScaledVector(N,-r*s)}}}for(let t of e)t.pos.copy(t.posGalaxy)}let P=[],ee=new Set,te=`夜空.星空.夜景.静か.物語.季節.記憶.風景.時間.世界.言葉.文化.歴史.自然.自由.未来.希望.音楽.映画.珈琲.書店.旅館.温泉.神社.庭園.伝統.芸術.建築.文学.写真.書道.陶器.織物.扇子.彫刻.絵画.着物.職人.名物.菓子.旅行.電車.夢.心.光.風.雨.海.山.森.花.道.空`.split(`.`),ne=0;for(let e of te){let t=f.get(e);if(t==null||ee.has(t))continue;ee.add(t);let n=a[t],r=ne/48*Ap+Np(ne*13)*.3,i=18+Np(ne*19)*86,o=new W(Math.cos(r)*i,40+Np(ne*23)*120,-68+Math.sin(r)*i-Np(ne*29)*55);P.push({kind:1,wi:t,ki:-1,constIdx:-2,gi:-1,text:n[0],reading:n[1],meaning:n[2],offset:null,basePos:o.clone(),pos:o,scaleH:2+Np(ne*7)*.65}),ne++}let F=[...j].sort((e,t)=>t.masteryStage-e.masteryStage||t.words.length-e.words.length);for(let e of F){if(P.length>=2050)break;let t=e.words.filter(e=>!ee.has(e)).map(e=>({wi:e,row:a[e]})).filter(e=>e.row&&e.row[0]&&e.row[0].length<=4).sort((t,n)=>{let r=t.row[0].length===2&&t.row[0]!==e.ch?20:t.row[0]===e.ch?0:8;return(n.row[0].length===2&&n.row[0]!==e.ch?20:n.row[0]===e.ch?0:8)+(n.row[3]||0)-(r+(t.row[3]||0))})[0];if(!t)continue;ee.add(t.wi);let n=t.row,r=e.isKnown||(n[3]||0)>=4,i=-(e.baseScale*1.48+.95);P.push({kind:+!!r,wi:t.wi,ki:e.ki,constIdx:e.constIdx,gi:-1,text:n[0],reading:n[1],meaning:n[2],offset:new W(0,i,.8),pos:e.pos.clone().add(new W(0,i,.8)),scaleH:r?1.65:1.24})}u.forEach((e,t)=>{let n=t/Math.max(1,u.length)*Ap*2+Np(t*17)*.4,r=185+Np(t*23)*235,i=h.y+Math.sin(n*1.5)*95+(Np(t*29)-.5)*90+38;P.push({kind:3,wi:-1,ki:-1,constIdx:-3,gi:t,text:e.p,reading:e.lv,meaning:e.mEn,offset:null,pos:new W(h.x+Math.cos(n)*r,Mp(i,200,480),h.z+Math.sin(n)*r),scaleH:2.15})});let re=l.slice(0,300);return re.forEach((e,t)=>{if(!e?.[0]||e[0].length>5)return;let n=t/Math.max(1,re.length)*Ap,r=310+(Np(t*11)-.5)*145;P.push({kind:2,wi:-1,ki:-1,constIdx:-3,gi:-1,text:e[0],reading:e[0],meaning:e[1]||``,offset:null,pos:new W(h.x+Math.cos(n)*r,420+Np(t*13)*85,h.z+Math.sin(n)*r),scaleH:1.42})}),{realmRecords:b,constsByRealm:x,constRecords:S,constByKey:C,majorConstIndices:w,constWordScore:g,soundSeriesMeta:A,starRecords:j,starsByConst:M,floatingWords:P}}var Fp=(e,t,n)=>Math.min((e*.22+2.379)*n*1.12,t*.195)*1.38;function Ip(e,t,n,r=-1,{eyeDist:i=118,glyph:a=2.42}={}){let o=e.center,s=[...t].sort((t,n)=>(n.ki===r?2:0)-(t.ki===r?2:0)||+(n.ch===e.key||n.ch===e.carryForm)-(t.ch===e.key||t.ch===e.carryForm)||n.words.length-t.words.length||t.strokes-n.strokes),c=[],l=[],u=new Set,d=new W,f=new W,p=new W;function m(e,t,n=.16,r=5){d.addVectors(e,t).multiplyScalar(.5);let i=t.x-e.x,a=t.y-e.y;d.x+=-a*n,d.y+=i*n,d.z+=1.4;for(let n=0;n<r;n++){let i=n/r,a=(n+1)/r,o=1-i,s=1-a;f.set(o*o*e.x+2*o*i*d.x+i*i*t.x,o*o*e.y+2*o*i*d.y+i*i*t.y,o*o*e.z+2*o*i*d.z+i*i*t.z),p.set(s*s*e.x+2*s*a*d.x+a*a*t.x,s*s*e.y+2*s*a*d.y+a*a*t.y,s*s*e.z+2*s*a*d.z+a*a*t.z),c.push(f.x,f.y,f.z,p.x,p.y,p.z)}}let h=s.length>18?3:2,g=Array(h).fill(null);s.forEach((e,t)=>{if(t===0)e.posZone.set(o.x,o.y+.5,o.z+18);else{let n=(t-1)%h,r=Math.floor((t-1)/h)+1,i=Math.sqrt(r),a=n/h*Ap+.32+r*.46+(n%2?.06:-.06),s=16.5+i*18.8,c=10.6+i*10.8,l=14.5-i*5.8+Math.sin(a*2)*4.2;e.posZone.set(o.x+Math.cos(a)*s,o.y+Math.sin(a)*c,o.z+l)}e.targetPos=e.posZone});let _={x:o.x+i*.04,y:o.y+1+i*.02,z:o.z+6+i},v=s.map(e=>{let t=Math.max(20,_.z-e.posZone.z);return{sr:e,d:t,u:(e.posZone.x-_.x)/t,v:(e.posZone.y-_.y)/t,r:Fp(e.baseScale,t,a)*.44/t}});for(let e=0;e<160;e++){let e=!1;for(let t=0;t<v.length;t++){let n=v[t];for(let r=t+1;r<v.length;r++){let i=v[r],a=n.u-i.u,o=n.v-i.v,s=n.r+i.r-Math.abs(a),c=(n.r+i.r)*1.12-Math.abs(o);if(s<=0||c<=0)continue;e=!0;let l=t===0?0:.5;if(s<c){let e=(a<0?-s:s)*.9;n.u+=e*l,i.u-=e*(1-l)}else{let e=(o<0?-c:c)*.9;n.v+=e*l,i.v-=e*(1-l)}}}if(!e)break}for(let e of v)e.sr.posZone.x=_.x+e.u*e.d,e.sr.posZone.y=_.y+e.v*e.d;s.forEach((e,t)=>{if(t===0)for(let t=0;t<h;t++)g[t]=e.posZone;else{let n=(t-1)%h,r=Math.floor((t-1)/h)+1,i=g[n];i&&m(i,e.posZone,r===1?.14:.09,5),g[n]=e.posZone}});let y=Math.min(s.length,r>=0?8:11);for(let e=0;e<y;e++){let t=s[e],i=e===0?r>=0?4:3:e<6?2:1,a=(t.words||[]).filter(e=>!u.has(e)).map(e=>({wi:e,row:n[e]})).filter(e=>e.row&&e.row[0]&&e.row[0].length>=2&&e.row[0].length<=4).sort((e,t)=>(t.row[3]||0)-(e.row[3]||0)),c=0;for(let n of a){if(c>=i||l.length>=22)break;u.add(n.wi);let r=t.posZone.clone().sub(o),a=e===0?c/Math.max(1,i)*Ap-.35:Math.atan2(r.y,r.x)+(c===0?.48:-.48),s=e===0?11.4:8.6,d=new W(t.posZone.x+Math.cos(a)*s*1.24,t.posZone.y+Math.sin(a)*s*.72,t.posZone.z+2.4);l.push({wi:n.wi,ki:t.ki,text:n.row[0],reading:n.row[1]||``,meaning:String(n.row[2]||``).split(`,`)[0],pos:d,parentPos:t.posZone.clone(),isCore:e===0}),m(t.posZone,d,.1,3),c++}}return{sorted:s,guideVerts:c,wordSatellites:l}}var Lp=Math.PI*2,Rp=new W(0,0,1),zp=new W(1,0,0),Bp=e=>e<0?0:e>1?1:e,Vp=e=>{let t=Bp(e);return t*t*(3-2*t)},Hp=e=>e-Math.floor(e),Up=e=>Hp(Math.sin(e*127.1+311.7)*43758.5453123),Wp=e=>{let t=Math.floor(e),n=e-t,r=n*n*(3-2*n);return Up(t)*(1-r)+Up(t+1)*r};function Gp(e){let t=(Array.isArray(e)?e:[]).map(e=>{let t=e&&e.center;return t?Array.isArray(t)||ArrayBuffer.isView(t)?new W(t[0]||0,t[1]||0,t[2]||0):new W(t.x||0,t.y||0,t.z||0):new W}),n=t.length;return function(e){if(n===0)return new W;if(n===1)return t[0].clone();let r=Bp(e)*(n-1),i=Math.round(r);if(Math.abs(r-i)<1e-10)return t[i].clone();let a=Math.min(n-2,Math.floor(r)),o=r-a,s=t[a],c=t[a+1],l=a>0?t[a-1]:s.clone().multiplyScalar(2).sub(c),u=a+2<n?t[a+2]:c.clone().multiplyScalar(2).sub(s),d=Math.max(1e-5,l.distanceTo(s)),f=Math.max(1e-5,s.distanceTo(c)),p=Math.max(1e-5,c.distanceTo(u)),m=.5,h=0+d**m,g=h+f**m,_=g+p**m,v=h+o*(g-h),y=1/h,b=1/(g-h),x=1/(_-g),S=1/g,C=1/(_-h),w=l.clone().multiplyScalar((h-v)*y).addScaledVector(s,+v*y),T=s.clone().multiplyScalar((g-v)*b).addScaledVector(c,(v-h)*b),E=c.clone().multiplyScalar((_-v)*x).addScaledVector(u,(v-g)*x),D=w.multiplyScalar((g-v)*S).addScaledVector(T,+v*S),O=T.multiplyScalar((_-v)*C).addScaledVector(E,(v-h)*C);return D.multiplyScalar((g-v)*b).addScaledVector(O,(v-h)*b)}}var Kp=192,qp=7,Jp=112,Yp=3,Xp=[{width:34,depth:-62,offsetN:21,offsetB:15,swayFreq:.71,swayFreq2:1.37,liftFreq:.53,depthFreq:.47,depthSway:12,phase:.07,phase2:.31,phase3:.61,widthFreq:3.1,pinchFreq:1.13,tilt:-.21,twist:.34,curl:4.6,curl2:2.4,curlFreq:1.11,fold:5,fray:1.15,frayFreq:83,tone:.13,seed:.37},{width:27,depth:-96,offsetN:-17,offsetB:12,swayFreq:.63,swayFreq2:1.19,liftFreq:.59,depthFreq:.39,depthSway:10,phase:.46,phase2:.14,phase3:.82,widthFreq:2.6,pinchFreq:1.41,tilt:.17,twist:-.29,curl:3.4,curl2:2,curlFreq:.93,fold:4.2,fray:1,frayFreq:91,tone:.39,seed:1.73},{width:42,depth:-135,offsetN:14,offsetB:-18,swayFreq:.49,swayFreq2:1.47,liftFreq:.43,depthFreq:.51,depthSway:15,phase:.23,phase2:.67,phase3:.05,widthFreq:3.7,pinchFreq:.89,tilt:-.33,twist:.41,curl:5.6,curl2:3.1,curlFreq:1.29,fold:6.4,fray:1.3,frayFreq:74,tone:.61,seed:3.11},{width:24,depth:-177,offsetN:-11,offsetB:-14,swayFreq:.57,swayFreq2:1.29,liftFreq:.67,depthFreq:.45,depthSway:9,phase:.78,phase2:.42,phase3:.36,widthFreq:2.9,pinchFreq:1.27,tilt:.28,twist:-.37,curl:3.1,curl2:1.7,curlFreq:1.07,fold:3.7,fray:.9,frayFreq:88,tone:.82,seed:4.49}],Zp=[{width:1.35,depth:-60,offsetN:16,offsetB:11,swayFreq:.83,swayFreq2:1.53,liftFreq:.61,depthFreq:.55,depthSway:7,phase:.12,phase2:.76,phase3:.28,widthFreq:4.3,pinchFreq:1.71,tilt:-.36,twist:.31,curl:1,curl2:.7,curlFreq:1.37,fold:.8,fray:.28,frayFreq:97,tone:.96,seed:5.23},{width:.82,depth:-68,offsetN:-19,offsetB:9,swayFreq:.73,swayFreq2:1.43,liftFreq:.51,depthFreq:.43,depthSway:6,phase:.39,phase2:.22,phase3:.69,widthFreq:5.1,pinchFreq:1.39,tilt:.22,twist:-.27,curl:.82,curl2:.56,curlFreq:1.19,fold:.65,fray:.2,frayFreq:103,tone:.9,seed:6.71},{width:2.1,depth:-91,offsetN:7,offsetB:-15,swayFreq:.61,swayFreq2:1.61,liftFreq:.57,depthFreq:.49,depthSway:8,phase:.68,phase2:.51,phase3:.17,widthFreq:3.8,pinchFreq:1.87,tilt:-.19,twist:.35,curl:1.2,curl2:.8,curlFreq:1.33,fold:1.1,fray:.32,frayFreq:89,tone:.99,seed:8.17},{width:.62,depth:-113,offsetN:-10,offsetB:-10,swayFreq:.91,swayFreq2:1.31,liftFreq:.47,depthFreq:.37,depthSway:5,phase:.19,phase2:.83,phase3:.47,widthFreq:5.7,pinchFreq:1.57,tilt:.32,twist:-.33,curl:.7,curl2:.45,curlFreq:1.47,fold:.5,fray:.16,frayFreq:109,tone:.88,seed:9.43},{width:1.65,depth:-132,offsetN:22,offsetB:6,swayFreq:.55,swayFreq2:1.21,liftFreq:.63,depthFreq:.53,depthSway:7,phase:.57,phase2:.33,phase3:.91,widthFreq:4.9,pinchFreq:1.09,tilt:-.29,twist:.29,curl:1.05,curl2:.64,curlFreq:1.23,fold:.9,fray:.25,frayFreq:94,tone:.94,seed:11.29},{width:.95,depth:-151,offsetN:-14,offsetB:14,swayFreq:.79,swayFreq2:1.69,liftFreq:.41,depthFreq:.41,depthSway:6,phase:.84,phase2:.62,phase3:.13,widthFreq:4.1,pinchFreq:1.63,tilt:.25,twist:-.31,curl:.78,curl2:.5,curlFreq:1.41,fold:.72,fray:.18,frayFreq:101,tone:.92,seed:12.77},{width:1.15,depth:-169,offsetN:4,offsetB:-11,swayFreq:.67,swayFreq2:1.11,liftFreq:.69,depthFreq:.59,depthSway:5,phase:.31,phase2:.91,phase3:.53,widthFreq:5.3,pinchFreq:1.49,tilt:-.24,twist:.33,curl:.9,curl2:.58,curlFreq:1.31,fold:.8,fray:.22,frayFreq:87,tone:.91,seed:14.13}],Qp={p:new W,t:new W,n:new W,b:new W};function $p(e,t,n){let r=.0015,i=e(t),a=e(Math.max(0,t-r)),o=e(Math.min(1,t+r)).sub(a);return o.lengthSq()<1e-12&&o.set(1,0,0),o.normalize(),n.t.copy(o),n.p.copy(i),n.n.crossVectors(o,Rp),n.n.lengthSq()<1e-10&&n.n.crossVectors(o,zp),n.n.normalize(),n.b.crossVectors(o,n.n).normalize(),n}function em(e,t,n,r){let i=Math.sin(Lp*(t*e.swayFreq+e.phase)+e.seed*2.1),a=Math.cos(Lp*(t*e.swayFreq2+e.phase2)+e.seed*1.7);Math.sin(Lp*(t*e.liftFreq+e.phase3)+e.seed*.9);let o=e.offsetN*(.58*i+.42*a)+4.2*Math.sin(Lp*t*2.31+e.seed),s=e.offsetB*(.58*a-.42*i)+3.4*Math.cos(Lp*t*1.73+e.seed*3);return r.copy(n.p).addScaledVector(n.n,o).addScaledVector(n.b,s),r.z+=e.depth+e.depthSway*Math.sin(Lp*(t*e.depthFreq+e.phase)+e.seed),r}function tm(e,t){let n=Vp(t/.055)*Vp((1-t)/.075),r=Wp(t*e.widthFreq+e.seed*13),i=.5+.5*Math.sin(Lp*(t*e.pinchFreq+e.phase2)+1.3);return e.width*n*(.43+.57*r)*(.78+.22*i)}function nm(e,t,n,r){let i=n+1,a=t.length*i*r,o=new Float32Array(a*3),s=new Float32Array(a*2),c=new Float32Array(a),l=new Float32Array(a),u=new Uint16Array(t.length*n*(r-1)*6),d=new W,f=new W,p=new W,m=0;for(let a=0;a<t.length;a++){let h=t[a],g=a*i*r;for(let t=0;t<i;t++){let i=t/n,a=$p(e,i,Qp);em(h,i,a,d);let _=tm(h,i),v=h.tilt+h.twist*Math.sin(Lp*(i+h.phase))+.16*Math.sin(Lp*i*1.7+h.seed);f.copy(a.n).multiplyScalar(Math.cos(v)).addScaledVector(a.b,Math.sin(v));for(let e=0;e<r;e++){let n=r===1?.5:e/(r-1),u=n-.5,m=Math.abs(u)*2,v=.5-Math.abs(u),y=h.fray*m*m*m*(Wp(i*h.frayFreq+h.seed*7)-.5),b=u*_+y,x=h.curl*v*Math.sin(Lp*(i*h.curlFreq+h.phase)+h.seed*2)+h.curl2*Math.sin(Lp*(i*.8+u*.7)+h.seed),S=h.fold*u*u*Math.sin(Lp*(i*.6+h.phase2)+h.seed*4);p.copy(d).addScaledVector(f,b).addScaledVector(a.b,x).addScaledVector(a.n,S);let C=g+t*r+e;o[C*3]=p.x,o[C*3+1]=p.y,o[C*3+2]=p.z,s[C*2]=i,s[C*2+1]=n,c[C]=h.tone,l[C]=h.seed}if(t<n)for(let e=0;e<r-1;e++){let n=g+t*r+e,i=n+1,a=n+r,o=a+1;u[m++]=n,u[m++]=a,u[m++]=i,u[m++]=i,u[m++]=a,u[m++]=o}}}let h=new Pn;return h.setAttribute(`position`,new yn(o,3)),h.setAttribute(`uv`,new yn(s,2)),h.setAttribute(`aTone`,new yn(c,1)),h.setAttribute(`aSeed`,new yn(l,1)),h.setIndex(new yn(u,1)),h.computeBoundingSphere(),h}var rm=`
  attribute float aTone;
  attribute float aSeed;

  varying vec2 vUv;
  varying float vTone;
  varying float vSeed;
  varying float vDepth;

  void main() {
    vUv = uv;
    vTone = aTone;
    vSeed = aSeed;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    vDepth = -mvPosition.z;
    gl_Position = projectionMatrix * mvPosition;
  }
`,im=`
  uniform float uTime;
  uniform float uFade;
  uniform float uLight;
  uniform float uGold;
  uniform float uOpacity;

  varying vec2 vUv;
  varying float vTone;
  varying float vSeed;
  varying float vDepth;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float hash11(float n) {
    return fract(sin(n * 127.1 + 311.7) * 43758.5453123);
  }

  float noise11(float x) {
    float i = floor(x);
    float f = fract(x);
    float s = f * f * (3.0 - 2.0 * f);
    return mix(hash11(i), hash11(i + 1.0), s);
  }

  float silkWobble(float x, float seed) {
    return 0.5 + 0.5 * sin(x + seed * 6.2831853 + 1.7 * sin(x * 0.37 + seed * 11.0));
  }

  void main() {
    float u = clamp(vUv.x, 0.0, 1.0);
    float v = clamp(vUv.y, 0.0, 1.0);
    float edge = min(v, 1.0 - v);
    float seed = vSeed;

    float coarse = silkWobble(u * 11.0, seed);
    float thread = pow(0.5 + 0.5 * sin(v * 38.0 + 1.7 * sin(u * 11.0 + seed * 7.0)), 5.0);
    float micro = pow(0.5 + 0.5 * sin(v * 103.0 + 2.9 * sin(u * 7.0 + seed * 4.0) + u * 0.7), 15.0);
    float tip = smoothstep(0.0, 0.045, u) * smoothstep(0.0, 0.06, 1.0 - u);

    vec3 colour;
    float alpha;

    if (uGold > 0.5) {
      // Sparse antique-gold shards with a narrow filament core.
      float shard = smoothstep(0.54, 0.80,
        mix(noise11(u * 31.0 + seed * 17.0),
            noise11(u * 79.0 + seed * 5.0 + v * 2.0), 0.42));
      float fleck = smoothstep(0.38, 0.72,
        noise11(u * 113.0 + seed * 3.0 + 2.2 * noise11(v * 6.0 + seed)));
      float feather = smoothstep(0.01, 0.34, edge);
      float core = pow(1.0 - abs(v * 2.0 - 1.0), 2.1);
      float filament = pow(0.5 + 0.5 * sin(v * 57.0 + u * 1.1 + seed * 9.0), 9.0);
      alpha = tip * feather * (0.18 + 0.82 * shard) * (0.34 + 0.66 * fleck)
        * (0.34 + 0.66 * core) * uOpacity;
      colour = mix(vec3(0.46, 0.19, 0.035), vec3(1.0, 0.64, 0.17),
        0.28 + 0.56 * core + 0.22 * shard);
      colour += vec3(0.62, 0.39, 0.13) * filament * (0.35 + 0.65 * shard);
    } else {
      // Torn, feathered silk edge with a slowly flowing transparent veil.
      float tear = 0.030 + 0.085 * noise11(u * 9.0 + seed * 6.7)
        + 0.018 * sin(u * 61.0 + seed * 5.0);
      float body = smoothstep(tear, tear + 0.16, edge);
      body *= tip;

      float veil = smoothstep(0.62, 0.92,
        noise11(u * 23.0 + seed * 5.1 + 1.4 * noise11(v * 4.2 + seed)));
      body *= 1.0 - 0.44 * veil;
      body *= clamp(0.55 + 0.62 * thread + 0.16 * micro, 0.0, 1.35);

      vec3 deep = mix(vec3(0.016, 0.044, 0.245), vec3(0.022, 0.10, 0.40),
        0.5 + 0.5 * sin(u * 4.1 + seed * 3.0));
      vec3 turquoise = mix(vec3(0.016, 0.27, 0.30), vec3(0.032, 0.43, 0.42), coarse);
      vec3 mutedPeacock = vec3(0.028, 0.19, 0.185);
      vec3 mutedOchre = vec3(0.30, 0.17, 0.055);

      float palette = clamp(vTone + 0.26 * coarse + 0.10 * thread, 0.0, 1.0);
      colour = mix(deep, turquoise, smoothstep(0.16, 0.88, palette));
      colour = mix(colour, mix(mutedPeacock, mutedOchre, smoothstep(0.42, 0.95, palette)),
        uLight * 0.58);

      float irid = 0.5 + 0.5 * sin(u * 2.7 + v * 3.5 + seed * 14.0 - uTime * 0.032);
      colour += vec3(-0.010, 0.035, 0.045) * (irid - 0.5);
      float goldTrace = smoothstep(0.78, 1.0, thread) * smoothstep(0.10, 0.55, edge);
      colour = mix(colour, vec3(0.48, 0.235, 0.055), goldTrace * 0.16);

      vec2 cell = vec2(u * 640.0, v * 46.0 + seed * 37.0);
      float dust = hash21(floor(cell));
      float mica = smoothstep(0.985, 1.0, dust) * smoothstep(0.05, 0.45, edge);
      colour += vec3(0.68, 0.57, 0.39) * mica * 0.9;
      alpha = body * uOpacity + mica * 0.10;
    }

    // A barely perceptible depth wash keeps the layered leaves readable.
    colour *= mix(0.82, 1.06, smoothstep(80.0, 360.0, vDepth));
    gl_FragColor = vec4(colour, clamp(alpha * uFade, 0.0, 1.0));
  }
`;function am(e,t){return new zi({uniforms:{uTime:{value:0},uFade:{value:0},uLight:{value:0},uGold:{value:+!!e},uOpacity:{value:t}},vertexShader:rm,fragmentShader:im,transparent:!0,depthWrite:!1,depthTest:!0,side:2,blending:2,forceSinglePass:!0,toneMapped:!1})}function om(e){let t=Gp(e),n=new jt;n.name=`sky-current`,n.visible=!1;let r=nm(t,Xp,Kp,qp),i=nm(t,Zp,Jp,Yp),a=am(!1,.2),o=am(!0,.82),s=new Y(r,a);s.name=`sky-current-silk`,s.frustumCulled=!1,s.renderOrder=1;let c=new Y(i,o);c.name=`sky-current-glints`,c.frustumCulled=!1,c.renderOrder=2,n.add(s,c);let l=!1;function u(e={}){if(l)return;e||={};let t=e.sky===void 0?1:e.sky,r=e.zone===void 0?0:e.zone,i=e.focus===void 0?0:e.focus,s=e.galaxy===void 0||e.galaxy,c=e.reduced===!0,u=e.light===!0,d=Number.isFinite(e.time)?e.time:0,f=s===!1?0:Vp(t)*(1-Vp(r))*(1-Vp(i));for(let e of[a,o]){let t=e.uniforms;t.uFade.value=f,t.uLight.value=+!!u,c||(t.uTime.value=d)}n.visible=f>.002}function d(){l||(l=!0,n.visible=!1,r.dispose(),i.dispose(),a.dispose(),o.dispose(),n.clear())}return{root:n,update:u,dispose:d}}var sm=e=>typeof e==`number`&&Number.isFinite(e),cm=e=>e<=0?0:e>=1?1:e,lm=e=>e*e*(3-2*e),um=Math.PI*2;function dm(e,t){let n=(t-e)%um;return n>Math.PI&&(n-=um),n<-Math.PI&&(n+=um),n}function fm(e){return!e||!sm(e.x)||!sm(e.y)||!sm(e.z)?null:new W(e.x,e.y,e.z)}function pm(e,t,n,r){let i=e.clone().applyMatrix4(t.matrixWorldInverse);if(!sm(i.x)||!sm(i.y)||!sm(i.z))return null;let a=-i.z;if(!(a>0)||!sm(a))return null;let o=e.clone().project(t);return!sm(o.x)||!sm(o.y)||!sm(o.z)?null:{x:(o.x+1)*n*.5,y:(1-o.y)*r*.5,depth:a}}function mm(e,t,n,r){if(!e||typeof e!=`object`||!t||!t.matrixWorldInverse||!sm(n)||!sm(r)||n<=0||r<=0)return null;let i=fm(e.center),a=fm(e.across),o=fm(e.down),s=e.ink;if(!i||!a||!o||!s||typeof s!=`object`||!sm(s.x)||!sm(s.y))return null;let c=pm(i,t,n,r);if(!c)return null;let l=pm(i.clone().addScaledVector(a,-.5),t,n,r),u=pm(i.clone().addScaledVector(a,.5),t,n,r),d=pm(i.clone().addScaledVector(o,-.5),t,n,r),f=pm(i.clone().addScaledVector(o,.5),t,n,r);if(!l||!u||!d||!f)return null;let p=pm(i.clone().addScaledVector(a,s.x).addScaledVector(o,s.y),t,n,r);if(!p)return null;let m=u.x-l.x,h=u.y-l.y,g=f.x-d.x,_=f.y-d.y,v=m*_-h*g;if(!sm(v)||!(v>1e-9))return null;let y={char:e.char,ki:e.ki,index:e.index,color:e.color,font:e.font,ink:{x:s.x,y:s.y},x:c.x,y:c.y,a:m,b:h,c:g,d:_,pointer:{x:p.x,y:p.y},width:n,height:r,depth:c.depth};return sm(t.fov)&&t.fov>0&&t.fov<180&&(y.fov=t.fov),y}function hm(e){if(!e||typeof e!=`object`||!e.ink)return null;let{ink:t}=e;return![e.x,e.y,e.a,e.b,e.c,e.d,e.width,e.height,e.depth,t.x,t.y].every(sm)||!(e.width>0)||!(e.height>0)||!(e.depth>0)||!(e.a*e.d-e.b*e.c>0)?null:e}function gm(e,t,n){let{a:r,b:i,c:a,d:o}=e,s=Math.hypot(r,i);if(!sm(s)||!(s>0))return null;let c=r/s,l=i/s,u=c*a+l*o,d=-l*a+c*o;if(!sm(d)||!(d>0))return null;let f=lm(n),p=s+(t-s)*f,m=d+(t-d)*f,h=u*(1-f),g=Math.atan2(i,r)*(1-f),_=Math.cos(g),v=Math.sin(g);return{a:_*p,b:v*p,c:_*h-v*m,d:v*h+_*m}}function _m(e,t,n,r,i,a){let o=e.width,s=e.height,c=sm(e.fov)&&e.fov>0&&e.fov<180?e.fov:a,l=s*.5/Math.tan(c*Math.PI/360),u=i*.5/Math.tan(a*Math.PI/360);if(!sm(l)||!(l>0)||!sm(u)||!(u>0))return null;let d=u/l;if(!sm(d)||!(d>0))return null;let f={a:e.a*d,b:e.b*d,c:e.c*d,d:e.d*d},p=f.a*f.d-f.b*f.c;if(!(p>0))return null;let m=r*.5+(e.x-o*.5)*d,h=i*.5+(e.y-s*.5)*d,g=64*d,_=Df({origin:{x:m,y:h,size:Math.max(28,Math.sqrt(p)),depth:e.depth},destination:{x:r*.5,y:i*.5,size:g,depth:134},width:r,height:i,fov:a,progress:t,pointer:null,treatment:`lantern`,reduced:!1});if(!_)return null;let v;if(t<=0)v=f;else if(t>=1)v={a:_.size,b:0,c:0,d:_.size};else if(v=gm(f,_.size,t),!v)return null;let y=_.depth;return n===null?{x:_.x,y:_.y,a:v.a,b:v.b,c:v.c,d:v.d,depth:y}:{x:n.x-v.a*e.ink.x-v.c*e.ink.y,y:n.y-v.b*e.ink.x-v.d*e.ink.y,a:v.a,b:v.b,c:v.c,d:v.d,depth:y}}function vm(e,t={}){if(!e||typeof e!=`object`||!t||typeof t!=`object`)return null;let{progress:n,pointer:r=null,handover:i=null,width:a,height:o,fov:s=44,reduced:c=!1}=t;if(!sm(n)||!sm(a)||!sm(o)||!sm(s)||!(a>0)||!(o>0)||!(s>0)||!(s<180))return null;let l=hm(e);if(!l)return null;let u=null;if(r!==null){if(typeof r!=`object`||!sm(r.x)||!sm(r.y))return null;u={x:r.x,y:r.y}}let d=null;if(i!==null){if(typeof i!=`object`)return null;let e=i.pointer;if(!e||typeof e!=`object`||!sm(e.x)||!sm(e.y)||!sm(i.mix))return null;d={pointer:{x:e.x,y:e.y},mix:cm(i.mix)}}let f=c?n<.5?0:1:cm(n),p=_m(l,f,null,a,o,s);if(!p)return null;if(d!==null){let e=_m(l,f,d.pointer,a,o,s);if(!e)return null;let t=lm(d.mix);return t<=0?e:t>=1?p:{x:e.x+(p.x-e.x)*t,y:e.y+(p.y-e.y)*t,a:e.a+(p.a-e.a)*t,b:e.b+(p.b-e.b)*t,c:e.c+(p.c-e.c)*t,d:e.d+(p.d-e.d)*t,depth:e.depth+(p.depth-e.depth)*t}}return u===null?p:_m(l,f,u,a,o,s)}function ym(e,t,n){if(!sm(n)||!e||typeof e!=`object`||!t||typeof t!=`object`||!e.pivot||typeof e.pivot!=`object`||!t.pivot||typeof t.pivot!=`object`||!sm(e.pivot.x)||!sm(e.pivot.y)||!sm(e.pivot.z)||!sm(t.pivot.x)||!sm(t.pivot.y)||!sm(t.pivot.z)||!sm(e.dist)||!sm(t.dist)||!(e.dist>0)||!(t.dist>0)||!sm(e.pitch)||!sm(t.pitch)||!sm(e.yaw)||!sm(t.yaw))return null;let r=cm(n);if(r<=0)return{pivot:new W(e.pivot.x,e.pivot.y,e.pivot.z),dist:e.dist,pitch:e.pitch,yaw:e.yaw};if(r>=1)return{pivot:new W(t.pivot.x,t.pivot.y,t.pivot.z),dist:t.dist,pitch:t.pitch,yaw:t.yaw};let i=lm(r),a=i*i,o=i*i*i*i,s=e.pivot.x+(t.pivot.x-e.pivot.x)*o,c=e.pivot.y+(t.pivot.y-e.pivot.y)*a,l=e.pivot.z+(t.pivot.z-e.pivot.z)*i,u=e.dist+(t.dist-e.dist)*a,d=e.pitch+dm(e.pitch,t.pitch)*i,f=e.yaw+dm(e.yaw,t.yaw)*i;return[s,c,l,u,d,f].every(sm)?{pivot:new W(s,c,l),dist:u,pitch:d,yaw:f}:null}var bm=e=>typeof e==`number`&&Number.isFinite(e),xm=210,Sm=12;function Cm(e){let t=e;if(typeof t==`function`)try{t=t()}catch{return null}if(!t||typeof t!=`object`)return null;let n=bm(t.left)?t.left:t.x,r=bm(t.top)?t.top:t.y,{width:i,height:a}=t;return!bm(n)||!bm(r)||!bm(i)||!bm(a)||i<=0||a<=0?null:{left:n,top:r,width:i,height:a}}function wm(e){let t=e,n=0;for(;t&&n++<1024;){if(t.visible===!1)return!1;t=t.parent}return!0}function Tm(e){let t=e&&e.userData,n=t&&t.signTarget;return!n||typeof n!=`object`||typeof n.text!=`string`||!n.text.length||!bm(n.radius)||!n.pos||n.pos.isVector3!==!0||!bm(n.pos.x)||!bm(n.pos.y)||!bm(n.pos.z)||!n.mesh||typeof n.mesh!=`object`?null:n}function Em(e,t){if(!e||!Number.isInteger(e.ki)||e.ki<0||!Array.isArray(t))return null;let n=t[e.ki];if(!n||n.ch!==e.char)return null;let r=n.pos;return!r||r.isVector3!==!0||!bm(r.x)||!bm(r.y)||!bm(r.z)?null:r}function Dm(e,t,n){if(!e||!e.mesh||e.mesh.visible===!1||!wm(e.mesh)||!bm(e.radius)||e.radius<=0||!e.pos||e.pos.isVector3!==!0||!bm(e.pos.x)||!bm(e.pos.y)||!bm(e.pos.z)||!bm(t.fov)||t.fov<=0||t.fov>=180)return null;let r,i;try{r=e.pos.clone().applyMatrix4(t.matrixWorldInverse),i=e.pos.clone().project(t)}catch{return null}if(!r||!i)return null;let a=-r.z;if(!bm(a)||a<=0||!bm(i.x)||!bm(i.y)||!bm(i.z)||i.x<-1||i.x>1||i.y<-1||i.y>1)return null;let o=n.height*.5/Math.tan(t.fov*Math.PI/360),s=e.radius*o/a;if(!bm(o)||o<=0||!bm(s)||s<=0)return null;let c=n.left+(i.x+1)*n.width*.5,l=n.top+(1-i.y)*n.height*.5,u=n.left+n.width*.5,d=n.top+n.height*.5;return{sg:e,x:c,y:l,radius:s,centerDistance:(c-u)*(c-u)+(l-d)*(l-d)}}function Om({camera:e,targets:t,signs:n,stars:r,kanjiByChar:i,rect:a}={}){let o=new ro;o.near=0,o.far=xm;function s(n,s){if(!bm(n)||!bm(s)||!e||typeof e!=`object`)return null;let c=Cm(a);if(!c||n<c.left||n>c.left+c.width||s<c.top||s>c.top+c.height)return null;let l=(n-c.left)/c.width*2-1,u=1-(s-c.top)/c.height*2;if(!bm(l)||!bm(u)||l<-1||l>1||u<-1||u>1)return null;let d;try{o.setFromCamera(new U(l,u),e),d=o.intersectObjects(Array.isArray(t)?t:[],!0)}catch{return null}if(!Array.isArray(d)||!d.length)return null;d.sort((e,t)=>e.distance-t.distance);let f=null;for(let e of d)if(e&&e.object&&wm(e.object)){f=e;break}if(!f||!bm(f.distance)||!(f.distance<xm))return null;let p=Tm(f.object);if(!p)return null;let m=Hf(f,p,i);if(!m)return null;let h=Em(m,r);return!h||!mm(m,e,c.width,c.height)?null:{ink:m,target:h.clone(),source:p}}function c(t){if(!e||typeof e!=`object`)return null;let r=Cm(a);if(!r||!Array.isArray(n)||!n.length)return null;let i=[];for(let t of n){let n=Dm(t,e,r);n&&i.push(n)}if(!i.length)return null;i.sort((e,t)=>t.radius-e.radius||e.centerDistance-t.centerDistance);let o=t??null,c=0;for(let e of i){let t=e.radius*.22,n=e.radius*.5;for(let[r,i]of[[0,0],[0,-1],[0,1],[-1,-1],[1,-1],[-1,1],[1,1]]){if(c>=Sm)return null;c++;let a=s(e.x+r*t,e.y+i*n);if(a&&(o===null||a.ink.char===o))return a}}return null}return{pick:s,choose:c}}var km=e=>Math.max(0,Math.min(1,e)),Am=(e,t,n)=>{let r=km((n-e)/(t-e));return r*r*(3-2*r)},jm=Math.PI*2;function Mm(e,t=1){let n=e=>{let n=(e&255)/255;return t*(n<=.04045?n/12.92:((n+.055)/1.055)**2.4)};return[n(e>>16),n(e>>8),n(e)]}var Nm=Mm(397604),Pm=Mm(0xffdf99),Fm=Mm(0xffae4a),Im=1024;function Lm(e,t,n,r){let i=new e.BufferGeometry,a=new e.BufferAttribute(new Float32Array(Im*12),3),o=new e.BufferAttribute(new Float32Array(Im*16),4);a.setUsage(e.DynamicDrawUsage),o.setUsage(e.DynamicDrawUsage),i.setAttribute(`position`,a),i.setAttribute(`color`,o);let s=new Uint16Array(Im*6);for(let e=0,t=0;e<s.length;e+=6,t+=4)s[e]=t,s[e+1]=t+1,s[e+2]=t+2,s[e+3]=t,s[e+4]=t+2,s[e+5]=t+3;i.setIndex(new e.BufferAttribute(s,1));let c=new e.MeshBasicMaterial({vertexColors:!0,transparent:!0,depthTest:!1,depthWrite:!1,fog:!1,toneMapped:!1,side:e.DoubleSide,forceSinglePass:!0,blending:e.NormalBlending}),l=new e.Mesh(i,c);l.matrixAutoUpdate=!1,l.frustumCulled=!1,l.renderOrder=t.renderOrder-1,l.layers.set(0),l.raycast=()=>{},l.name=n,t.add(l);let u=new e.Color(r.color||`#ffe4b8`),d=.2126*u.r+.7152*u.g+.0722*u.b<.22,f={side:r.x<r.width*.5?1:-1,darkInk:d,v:b,line:x,glow:S,alpha:1},p=0,m,h,g,_,v,y;function b(e,t,n,r,i=1){let s=y/(1+n),c=m+e*s,l=h+t*s,u=Am(0,18,Math.min(c-19,g-c,l-_,v-l)),d=p*3,b=p*4;a.array[d]=e,a.array[d+1]=t,a.array[d+2]=n,o.array[b]=r[0],o.array[b+1]=r[1],o.array[b+2]=r[2],o.array[b+3]=km(i*f.alpha*u),p++}function x(e,t,n,r,i,a,o,s,c,l,u=l){let d=r-e,f=i-t,p=.5/Math.max(1e-6,Math.sqrt(d*d+f*f)),m=-f*p,h=d*p;b(e-m*o,t-h*o,n,c,l),b(r-m*s,i-h*s,a,c,u),b(r+m*s,i+h*s,a,c,u),b(e+m*o,t+h*o,n,c,l)}function S(e,t,n,r,i,a,o,s=6){for(let c=0;c<s;c++){b(e,t,n,a,o);for(let o=0;o<3;o++){let l=jm*(c+o*.5)/s;b(e+Math.cos(l)*r,t+Math.sin(l)*i,n,a,0)}}}function C(e,t,r,s,c,u){p=0;let{a:b,b:x,c:C,d:w,depth:T}=e,E=b*w-x*C;m=e.x,h=e.y,g=t-3,_=Math.min(r*.22,t<=820?100:65),v=r-Math.min(r*.22,t<=820?144:93),y=Math.min(58,t/6.2,Math.max(24,Math.sqrt(E)));let D=m-t*.5,O=h-r*.5;l.matrix.set(w*y/E,-C*y/E,(w*D-C*O)/E,0,x*y/E,-b*y/E,(x*D-b*O)/E,0,0,0,-T,0,0,0,0,1),l.matrixWorldNeedsUpdate=!0,f.halfX=.5*(Math.abs(b)+Math.abs(C))/y,f.halfY=.5*(Math.abs(x)+Math.abs(w))/y,f.inland=(f.side<0?m-26:t-m-7)/y,f.unit=y,f.light=[`hokusai`,`iwa`,`akafuji`,`shu`,`keyblock`,`rokusho`].includes(c),f.alpha=1,u(f,s),f.alpha=Am(0,.065,s)*Am(0,.022,1-s);let k=Math.max(.35,f.halfX),A=Math.max(.35,f.halfY);if(d?(S(0,A*.12,.018,k*2.2,A*2.14,Fm,.72,14),S(0,0,.015,k*1.98,A*2.02,Pm,.99,14)):S(0,0,.018,k*2.17,A*2.25,Nm,.86,14),p>Im*4||p%4)throw RangeError(`Invalid geometry in `+n);i.setDrawRange(0,p*1.5);for(let e of[a,o])e.clearUpdateRanges(),e.addUpdateRange(0,p*e.itemSize),e.needsUpdate=!0;l.visible=p>0}return{paint:C,release(){l.visible=!1,l.removeFromParent(),i.dispose(),c.dispose()}}}function Rm(e,t,n,r,i){let a=null,o=!1;function s(){a?.release(),a=null}return{paint(c,l,u,d,f,p){o||(f||!t.visible||!(d>0&&d<1)||!c||!(l>0&&u>0&&c.depth>0)||![c.x,c.y,c.a,c.b,c.c,c.d,c.depth,l,u].every(Number.isFinite)||!(c.a*c.d-c.b*c.c>1e-9)?s():(a??=Lm(e,t,r,n),a.paint(c,l,u,d,p,i)))},dispose(){s(),o=!0}}}var zm=[[16,68],[96,46],[154,88],[254,46],[312,88],[412,46],[466,32]],Bm=Mm(3632529),Vm=Mm(4486273),Hm=Mm(8563137),Um=Mm(2126465),Wm=Mm(0xd9f1ee),Gm=Mm(528930),Km=Mm(1516085),qm=Mm(3228762),Jm=Mm(0xd19744),Ym=Mm(0xffb84d),Xm=Mm(0xffb145),Zm=Mm(0xffedbc,1.16),Qm=Mm(0xfff6dc,1.18),$m=Mm(0xc16e2b),eh=Mm(0xffecc7,1.8),th=Mm(0xff5635,1.35),nh=Mm(2563878);function rh(e,t){let{side:n,v:r,line:i,glow:a}=e,o=Am(.18,.425,t)*Am(.08,.32,1-t);if(!o)return;e.alpha=o;let s=Am(1.9,7.3,e.inland),c=.92+s*.27,l=.1+t*.074,u=.025+t*.015,d=e.halfY+.91,f=2.04-3.53*t,p=.61,m=p*12.6/2.95,h=p*12.2/2.95,g=e.light?Vm:Bm,_=e=>.063+.032*(e+2)+(.0068-.0036*s)*(e+2)**2,v=e=>n*e*c,y=(e,t)=>(1+t)*d+e*(l+e*u),b=e=>Am(-2.15,-.32,e)*Am(0,5.8,16.2-e);for(let e=4;e>=0;e--){let t=f+m*e+h*.5,n=_(t),r=v(t),i=y(t,n);a(r,i-.18,n+.08,2.15,1.14,g,.122,9),a(r,i-.29,n+.04,1.48,.61,Xm,.043,6)}for(let e=0;e<52;e++){let t=-2.14+.352*e,r=t+.352,a=_(t),o=_(r),s=v(t),c=v(r),l=y(t,a)+.088,u=y(r,o)+.088,d=-.24*n,p=b(t),m=b(r),h=(.18+.55*Am(-.19,.04,t-f))*Am(0,6,16-t);i(s+d,l-.13,a+.03,c+d,u-.13,o+.03,.034,.034,Hm,.52*p,.52*m),i(s,l+.024,a,c,u+.024,o,.065,.065,Gm,p,m),i(s,l,a,c,u,o,.021,.021,Ym,p*h,m*h),e%3==1&&i(s,l+.018,a,s+d,l-.115,a+.03,.026,.023,Hm,.37*p)}for(let t=4;t>=0;t--){let i=f+m*t,s=i+h,c=_(i),l=_(s)-c,u=v(i),d=v(s)-u,b=y(i,c),x=y(s,c+l)-b,S=Math.min(.22,.09*x/Math.abs(d)+.033*t),C=t===0;e.alpha=o*(1-.56*Am(3.8,13.65,i+h*.5));function w(e,t,i,a,o){let s=u+d*e+n*(S*(1-t)-i*.25),f=b+x*e+p*(t-1)-i*.12;r(s,f,c+l*e+i*.023,a,o)}function T(e,t,n,r,i,a=i,o=1){w(e,n,0,i,o),w(t,n,0,i,o),w(t,r,0,a,o),w(e,r,0,a,o)}function E(e,t,n,r,i,a){w(e,0,n,i,1),w(t,0,n,i,1),w(t,0,r,a,1),w(e,0,r,a,1)}E(0,1,1,0,g,qm),E(.18,.71,.78,.23,Hm,Km),E(.74,.88,.76,.26,Hm,Km),E(0,1,.99,.84,Hm,g),T(.095,.245,.96,1.15,Gm),T(.76,.91,.96,1.15,Gm),T(0,1,0,1,qm,Gm),T(.01,.99,.024,.061,Hm,g),T(0,1,.66,.763,Um),T(0,1,.763,.797,Jm),T(.02,.98,.92,.965,qm);for(let e=0;e<zm.length;e++){let[n,r]=zm[e],i=(n+3)/512,a=(n+r-3)/512,o=e%2==1,s=(i+a)*.5,c=o?.158:.172,l=o?.53:.515;if(T(i-.007,a+.007,c-.033,l+.04,Gm),T(i,a,c,l,o?Qm:Zm,$m),T(i,a,c,c+.068,Zm),o)T(s-.006,s+.006,.114,.93,Km);else if(e!==6&&t<3){let t=s+(e===2?.018:-.014);T(t-.012,t+.012,.34,.43,nh,nh,.79),T(t-.021,t+.021,.43,l,nh,nh,.76)}}if(C){let e=(e,t,n,r,i,a=i)=>{w(0,n,e,i,1),w(0,n,t,i,1),w(0,r,t,a,1),w(0,r,e,a,1)};e(0,1,0,1,qm,Gm),e(.045,.955,.08,.57,Gm,g),e(.1,.9,.16,.28,Ym,Jm),e(.05,.95,.66,.76,Um,Jm);for(let e of[.15,.83]){let t=u+n*(S*.27-e*.25),r=b-p*.27-e*.12;a(t,r,c,.29,.18,Xm,.19),a(t,r,c,.06,.052,eh,.97,4)}}else t===4&&a(u+d,b+x-.17,c+l,.186,.122,th,.54)}e.alpha=o;let x=v(f),S=_(f),C=y(f,S);a(x,C-.51,S,.93,.65,Xm,.082,10),a(x-.25*n,C-.19,S,.72,.047,Wm,.28)}function ih(e,t,n){return Rm(e,t,n,`kyoto-night-train`,rh)}var ah=e=>typeof e==`number`&&Number.isFinite(e),oh=e=>e<=0?0:e>=1?1:e,sh=e=>({x:e.x,y:e.y}),ch=560,lh=155;function uh(e,t){return Math.max(lh,ch*Math.abs(t-e))}function dh(e={}){let t=typeof e.paint==`function`?e.paint:()=>{},n=typeof e.arrive==`function`?e.arrive:()=>{},r=0,i=!1,a=!1,o=null,s=null,c=0;function l(e){r=e,s=null,i=!1,o=null,c=0,t({progress:e}),n(e)}function u(e,n,a,l){let u=r,d=a&&o!==null?sh(o):null,f=d===null?0:c;s={from:u,to:e,start:n,duration:uh(u,e),handover:d,mix:f,trackForward:l},i=!0,d?(c=f,t({progress:u,handover:{pointer:sh(d),mix:f}})):t({progress:u})}function d(e){if(a||!s||!ah(e))return;let n=s,i=(e-n.start)/n.duration;if(!(i>0))return;if(i>=1){l(n.to);return}let o=kf(0,1,i);if(r=n.from+(n.to-n.from)*o,n.handover){let e;e=n.trackForward?n.mix+(1-n.mix)*oh(i/.58):kf(n.mix,1,i),c=e,t({progress:r,handover:{pointer:sh(n.handover),mix:e}})}else t({progress:r})}function f(e,n,l){a||ah(e)&&ah(l)&&n&&typeof n==`object`&&ah(n.x)&&ah(n.y)&&(s=null,c=0,r=oh(e),o={x:n.x,y:n.y},i=!0,t({progress:r,pointer:sh(o)}))}function p(e,t=!1){if(a||!ah(e))return;let n=+(r>=.5);s=null,t?l(n):u(n,e,!0,n===1)}function m(e,t,n=!1){!a&&ah(t)&&(e===0||e===1)&&(s=null,n?l(e):u(e,t,!0))}function h(){a||(a=!0,s=null,i=!1)}return{drag:f,release:p,to:m,tick:d,destroy:h,get progress(){return r},get active(){return i}}}function fh(e){return typeof e!=`string`||e.length===0?`256px serif`:/\d+(?:\.\d+)?px/.test(e)?e.replace(/\d+(?:\.\d+)?px/,`256px`):`256px ${e}`}function ph(e={},t=globalThis.document){let n=t.createElement(`canvas`);n.width=384,n.height=384;let r=n.getContext(`2d`);r.clearRect(0,0,384,384),r.save(),r.font=fh(e.font),r.textAlign=`center`,r.textBaseline=`middle`,r.fillStyle=e.color||`#ffe4b8`,r.shadowColor=`rgba(255, 186, 112, 0.55)`,r.shadowBlur=18,r.fillText(e.char==null?``:String(e.char),192,192),r.restore();let i=new ci(n);i.colorSpace=k;let a=new ki(1.5,1.5),o=new fr({map:i,transparent:!0,depthWrite:!1,depthTest:!1,toneMapped:!1}),s=new Y(a,o);s.renderOrder=1e3,s.matrixAutoUpdate=!1,s.frustumCulled=!1,s.raycast=()=>{};let c=!1,l=new rt;function u(e,t,n,r){if(c||!e||!t||!t.matrixWorld||!ah(n)||!ah(r)||n<=0||r<=0||!ah(e.x)||!ah(e.y)||!ah(e.depth)||e.depth<=0||!ah(e.a)||!ah(e.b)||!ah(e.c)||!ah(e.d)||!ah(t.fov)||t.fov<=0||t.fov>=180)return;let i=ah(t.zoom)&&t.zoom>0?t.zoom:1,a=2*e.depth*Math.tan(t.fov*Math.PI/360)/(r*i);!ah(a)||a<=0||(l.set(a*e.a,-a*e.c,0,a*(e.x-n*.5),-a*e.b,a*e.d,0,a*(r*.5-e.y),0,0,1,-e.depth,0,0,0,1),s.matrix.multiplyMatrices(t.matrixWorld,l),s.matrixWorldNeedsUpdate=!0)}function d(){c||(c=!0,s.removeFromParent(),a.dispose(),i.dispose(),o.dispose())}return{mesh:s,place:u,dispose:d}}var mh=(e,t,n)=>Math.max(t,Math.min(n,e)),hh=e=>e*e*(3-2*e),gh=({pivot:e,dist:t,pitch:n,yaw:r})=>({pivot:e.clone(),dist:t,pitch:n,yaw:r});function _h({canvas:e,stage:t,camera:n,scene:r,control:i,button:a,rect:o,pick:s,choose:c,open:l,ready:u,reduced:d,say:f,neighbors:p=[],now:m=()=>performance.now()}){let h=e.ownerDocument,g=new AbortController,_=(e,t,n)=>e.addEventListener(t,n,{signal:g.signal,capture:!0,passive:!1}),v=null,y=null,b=null,x=null,S=0,C=0,w=null,T=!1,E=null,D=Array.isArray(p)?p:[],O=null,k=e=>{e.preventDefault(),e.stopImmediatePropagation()},A=(e,t)=>({x:e-o().left,y:t-o().top});function j(){if(D.length&&!O){O=D.map(e=>e.visible===!0);for(let e of D)e.visible=!1}}function M(){let e=O;O=null,e&&D.forEach((t,n)=>{t.visible=e[n]})}function N(e){try{if(!e||typeof e.getBoundingClientRect!=`function`||e.isConnected===!1)return null;let t=e.getBoundingClientRect(),n=o();if(!t||!n||![t.left,t.top,t.width,t.height,n.left,n.top,n.width,n.height].every(e=>typeof e==`number`&&Number.isFinite(e))||!(t.width>0)||!(t.height>0)||!(n.width>0)||!(n.height>0))return null;let r=t.left+t.width*.5-n.left,i=t.top+t.height*.5-n.top;if(r<-t.width||r>n.width+t.width||i<-t.height||i>n.height+t.height)return null;let a=e.offsetWidth,s=typeof a==`number`&&Number.isFinite(a)&&a>0?t.width/a:1;return{x:r,y:i,size:Math.max(t.width,t.height),scale:Number.isFinite(s)&&s>0?s:1,rectWidth:n.width,rectHeight:n.height}}catch{return null}}function P(e){try{if(!e)return null;let t=o();if(!t||![e.x,e.y,e.size,e.rectWidth,e.rectHeight,t.width,t.height].every(e=>typeof e==`number`&&Number.isFinite(e))||!(e.size>0)||!(e.rectWidth>0)||!(e.rectHeight>0)||!(t.width>0)||!(t.height>0))return null;let n=t.width/e.rectWidth,r=t.height/e.rectHeight,i=e.x*n,a=e.y*r,s=e.size*Math.min(n,r);return![i,a,s].every(e=>typeof e==`number`&&Number.isFinite(e))||!(s>0)?null:{x:i,y:a,size:s,scale:e.scale}}catch{return null}}function te(e){let t=E;if(E=null,!t)return null;let n=e?N(t.halo)||P(t.home):null;try{t.animation?.cancel()}catch{}t.plate?.classList.remove(`is-ink-crossing`);try{t.panel?.classList?.remove(`is-ink-arrival`)}catch{}return n}function ne(e){if(!d()&&e.lastFrame)try{if(typeof t.querySelector!=`function`)return;let n=t.querySelector(`.fw-centre-kanji .fw-kanji-halo`);if(!n)return;let r=typeof n.closest==`function`?n.closest(`#fractal-stage`):null;if(!r)return;te(!1);let i=N(n);if(!i)return;try{r.classList.add(`is-ink-arrival`)}catch{return}let a={panel:r,halo:n,animation:null,home:i};if(E=a,typeof n.animate!=`function`)return;let o=e.lastFrame;if(![o.x,o.y,o.a,o.b,o.c,o.d].every(e=>typeof e==`number`&&Number.isFinite(e)))return;let s=Math.sqrt(Math.abs(o.a*o.d-o.b*o.c));if(!(s>0)||!Number.isFinite(s))return;let c=(o.x-i.x)/i.scale,l=(o.y-i.y)/i.scale,u=s/i.size;if(![c,l,u].every(e=>Number.isFinite(e)))return;try{a.animation=n.animate([{transform:`translate3d(${c}px, ${l}px, 0) scale(${Math.max(u,1e-4)})`},{transform:`translate3d(0px, 0px, 0) scale(1)`}],{duration:190,easing:`cubic-bezier(0.22, 1, 0.36, 1)`,fill:`both`});let e=a.animation?.finished,t=n.parentElement?.querySelector(`.fw-kanji-plate`);if(t&&typeof e?.then==`function`){let n=()=>{E===a&&t.classList.remove(`is-ink-crossing`)};a.plate=t,e.then(n,n),t.classList.add(`is-ink-crossing`)}}catch{}}catch{}}function F(e){let n=v;y=null,b=null,x=null,v=null,te(!1),M(),n&&(n.player.destroy(),n.light.dispose(),n.plane.dispose(),e&&re(n.start),t.classList.remove(`is-lifting-ink`),C=0)}function re(e){e&&i.flyTo(e.pivot,e.dist,{yaw:e.yaw,pitch:e.pitch,durationMs:0})}function ie(e,s=!1){if(v||T||!u()||!e?.ink||!e.target?.isVector3)return!1;let c=o(),f=mm(e.ink,n,c.width,c.height);if(!f)return!1;let p;try{p=ph(f,h)}catch{return!1}i.holdHere();let m=gh(i.state),g={pivot:e.target.clone(),dist:134,pitch:.012,yaw:.02},_={lifted:f,plane:p,start:m,dest:g,viaButton:s,inside:!1,source:e.source};return _.light=ih({BufferAttribute:yn,BufferGeometry:Pn,Color:q,DoubleSide:2,DynamicDrawUsage:ee,Mesh:Y,MeshBasicMaterial:fr,NormalBlending:1},p.mesh,f),v=_,p.mesh.visible=!1,r.add(p.mesh),j(),t.classList.add(`is-lifting-ink`),_.player=dh({paint(e){if(v!==_||_.inside)return;let{width:r,height:i}=o(),a=d(),s=vm(f,{...e,width:r,height:i,fov:n.fov,reduced:a}),c=ym(m,g,e.progress);if(s&&c){if(_.homeReturn&&!e.pointer&&!e.handover){let t=e.progress<=.5?0:hh((e.progress-.5)/.5);if(t>0){let e=Math.hypot(s.a,s.b),n=e>0?e+(_.homeReturn.size-e)*t:_.homeReturn.size,r=e>0?n/e:1;s={...s,x:s.x+(_.homeReturn.x-s.x)*t,y:s.y+(_.homeReturn.y-s.y)*t,a:s.a*r,b:s.b*r,c:s.c*r,d:s.d*r}}}_.lastFrame=s,a||re(c),p.mesh.visible=!a&&e.progress>1e-6,p.place(s,n,r,i),_.light.paint(s,r,i,e.progress,a,t.dataset?.look)}},arrive(e){if(v===_){if(e===1){if(d()&&re(ym(m,g,1)),p.mesh.visible=!1,t.classList.remove(`is-lifting-ink`),M(),_.inside=!0,x=null,l(f.ki)===!1){F(!0);return}ne(_)}else d()&&re(ym(m,g,0)),F(!1),s&&!T&&a?.focus({preventScroll:!0})}}}),!0}function ae(e,t=!1){let n=N(e);if(!n||e.checkVisibility?.({opacityProperty:!0,visibilityProperty:!0})===!1)return null;let r=o(),i=r.left+n.x,a=r.top+n.y,s=(t?e.querySelector(`.fw-hero-cv`):e)?.getBoundingClientRect();if(!s||!s.width||!s.height||!e.contains(h.elementFromPoint(i,a)))return null;let c=e.closest(`.is-flow #fractal-nodes`)?.getBoundingClientRect();return c&&(s.top<c.top+14-.5||s.bottom>c.bottom-20+.5||s.left<c.left||s.right>c.right)?null:(t||(n.size=Math.min(s.width,s.height)),n)}function oe(e,n){let r=v;if(r?.inside&&!d()){r.pendingHome=null;try{let{ki:i,char:a}=r.lifted,o;if(e.kind===`k`&&e.id===i){if(r.pendingHome=ae(t.querySelector(`.fw-centre-kanji .fw-kanji-halo`),!0),r.pendingHome||!n)return;o=n.querySelectorAll(`.fw-sw-text .fw-mark`)}else if(e.kind===`w`)o=t.querySelectorAll(`.fw-big-word .fw-word-char[data-open-k="`+i+`"]`);else return;let s=Array.from(o).filter(e=>e.textContent===a);s.length===1&&(r.pendingHome=ae(s[0]))}catch{}}}function I(){if(!v)return!1;let e=te(v.pendingHome===void 0);return v.pendingHome===void 0?e&&(v.homeReturn=e):v.homeReturn=v.pendingHome,v.pendingHome=void 0,v.inside=!1,x=null,b=null,y=null,j(),t.classList.add(`is-lifting-ink`),v.player.to(0,m(),d()),!0}function L(e){e&&k(e),v&&!v.inside&&F(!0),y=null,b=null,x=null}function R(e){if(T)return;if(v){if(v.inside)return;x!==null&&e-x>145&&(x=null,v.player.release(e,d())),v?.player.tick(e);return}if(!a||e<C)return;if(C=e+420,!u()){a.hidden=!0,w=null;return}let t=c();if(!t?.ink){a.hidden=!0,w=null;return}let n=f(`Lift `+t.ink.char,t.ink.char+`を空へ`);a.textContent!==n&&(a.textContent=n),w=t.ink.char,a.hidden=!1}a&&_(a,`click`,e=>{if(T||!u())return;if(v){k(e);return}let t=c(w);t?.ink&&t.ink.char===w&&(k(e),ie(t,!0)&&(y=null,b=null,x=null,v.player.to(1,m(),d())))}),_(e,`pointerdown`,e=>{if(!(T||e.button!==0||e.isPrimary===!1||e.shiftKey||b||y?.gripped||v?.inside)&&(S=0,v||u())){let t=v?null:s(e.clientX,e.clientY);if(!v&&!t)return;y={id:e.pointerId,x:e.clientX,y:e.clientY,hit:t,base:v?.player.progress||0,gripped:!1}}}),_(e,`pointermove`,t=>{if(!y||b||y.id!==t.pointerId)return;let n=y.y-t.clientY;if(!y.gripped){if(Math.hypot(n,y.x-t.clientX)<9)return;if(!v&&n<=0||Math.abs(n)<.96*Math.abs(t.clientX-y.x)){y=null,v&&L();return}if(!v&&!ie(y.hit)){y=null;return}y.gripped=!0,x=null;try{e.setPointerCapture(t.pointerId)}catch{}}if(!v)return;k(t);let r=mh(o().height*.28,90,215);v.homeReturn=null,v.player.drag(y.base+n/r,A(t.clientX,t.clientY),m())}),_(e,`pointerup`,e=>{if(!y||y.id!==e.pointerId)return;let t=y.gripped;if(y=null,!t||!v)return;k(e);let n=m();S=n+460;let r=e.timeStamp,i=v.player.progress>=.5&&Number.isFinite(r)&&r>0&&r<=n&&n-r<=64?r:n;v.player.release(i,d())}),_(e,`pointercancel`,e=>{!b&&y?.id===e.pointerId&&L(e)}),_(e,`click`,e=>{m()<S&&(k(e),S=0)}),_(t,`wheel`,t=>{if(T||t.target!==e||v?.inside)return;if(b||y?.gripped||!t.ctrlKey&&!t.metaKey||!Number.isFinite(t.deltaY)||t.deltaY===0){v&&L();return}if(!v&&(t.deltaY>0||!u()||!ie(s(t.clientX,t.clientY))))return;k(t);let n=t.deltaY*(t.deltaMode===1?16:t.deltaMode===2?o().height:1);x=m(),y=null,v.homeReturn=null,v.player.drag(v.player.progress-mh(n/144,-.46,.46),A(t.clientX,t.clientY),x)});function z(e){let[t,n]=e.touches;return{x:(t.clientX+n.clientX)/2,y:(t.clientY+n.clientY)/2,span:Math.hypot(t.clientX-n.clientX,t.clientY-n.clientY)}}_(t,`touchstart`,t=>{if(T||t.target!==e||v?.inside||t.touches.length!==2)return;let n=z(t);y=null,n.span<10||!v&&(!u()||!ie(s(n.x,n.y)))||(b={...n,base:v.player.progress},x=null,k(t))}),_(t,`touchmove`,e=>{if(!b||!v||e.touches.length!==2)return;let t=z(e);k(e),v.homeReturn=null,v.player.drag(b.base+Math.log2(Math.max(t.span,1)/b.span),A(t.x,t.y),m())}),_(t,`touchend`,e=>{!b||e.touches.length>=2||(b=null,S=m()+460,k(e),v?.player.release(m(),d()))}),_(t,`touchcancel`,t=>{t.target===e&&(y||b||v&&!v.inside)&&L(t)});let se=h.defaultView;return _(se,`blur`,e=>{e.target===se&&L()}),_(se,`keydown`,e=>{v&&!v.inside&&e.key===`Escape`&&(k(e),I())}),{tick:R,home:I,prepareHome:oe,interrupted:L,forget(){F(!1)},get inside(){return v?.inside===!0},get source(){return v?.inside?v.source:null},get heldKi(){return v?.inside?v.lifted.ki:null},get active(){return!!v&&!v.inside},destroy(){T||(T=!0,g.abort(),F(!1))}}}var vh=/[\u30a1-\u30f6\u30fd-\u30ff]/g;function yh(e){if(typeof e!=`string`)return null;let t=e;try{t=t.normalize(`NFKC`)}catch{}return t.replace(vh,e=>String.fromCharCode(e.charCodeAt(0)-96))}function bh({ready:e,open:t,wordRows:n,starRecords:r,kanjiByChar:i,hideWordSet:a}={}){let o=!0,s=null,c=0;function l(){if(!o||typeof e!=`function`)return!1;try{return!!e()}catch{return!1}}function u(e){return a?typeof a.has==`function`?a.has(e):Array.isArray(a)?a.includes(e):!1:!1}function d(e,n){if(typeof t!=`function`)return!1;try{return t(e,n)===!0}catch{return!1}}function f(e,t,n){if(!l()||!d(e,t))return!1;let r=typeof n==`function`?n:null,i=s;s=null;let a=c;return i&&i(!1),o&&a===c&&(s=r,c++),!0}function p(e,t){if(!l()||typeof e!=`string`||[...e].length!==1||!i||typeof i.get!=`function`)return!1;let n=i.get(e);if(!Number.isInteger(n)||n<0)return!1;let a=Array.isArray(r)?r[n]:null;return!a||a.ch!==e?!1:f(`k`,n,t)}function m(e,t,r){if(!l()||(typeof t==`function`&&r===void 0&&(r=t,t=void 0),typeof e!=`string`||e.length===0)||t!=null&&typeof t!=`string`||!Array.isArray(n))return!1;let i=typeof t==`string`,a=i?yh(t):null,o=-1;for(let t=0;t<n.length;t++){if(u(t))continue;let r=n[t];if(Array.isArray(r)&&r[0]===e&&(!i||typeof r[1]==`string`&&yh(r[1])===a)){if(o!==-1)return!1;o=t}}return o<0?!1:f(`w`,o,r)}function h(){let e=s;s=null,e&&e()}function g(){let e=s;s=null,e&&e(!1)}function _(){if(!o)return;o=!1;let e=s;s=null,e&&e(!1)}return{openKanji:p,openWord:m,close:h,supersede:g,destroy:_}}var xh=Math.PI*2,Sh=/[\u3400-\u9fff\uf900-\ufaff]/,Ch=(e,t,n)=>e<t?t:e>n?n:e;function wh(){return!!(window.matchMedia&&window.matchMedia(`(prefers-reduced-motion: reduce)`).matches)}function Th(e){return String(e||``).replace(/&/g,`&amp;`).replace(/</g,`&lt;`).replace(/>/g,`&gt;`)}function Eh(){try{let e=localStorage.getItem(`bunki_v10_known_kanji`);if(e){let t=JSON.parse(e);if(Array.isArray(t))return new Set(t)}}catch{}return new Set}function Dh(e){try{localStorage.setItem(`bunki_v10_known_kanji`,JSON.stringify([...e]))}catch{}}var Oh={pivot:new W(0,2.25,-14),dist:36,yaw:0,pitch:-.015},kh={pivot:new W(0,2.35,-30),dist:22,yaw:.02,pitch:-.02},Ah={pivot:new W(0,6.4,-74),dist:42,yaw:.02,pitch:-.06},jh={pivot:new W(-6.4,3.8,-96),dist:14.5,yaw:.14,pitch:-.04},Mh={pivot:new W(0,38,-68),dist:96,yaw:.08,pitch:-.11},Nh=new W(0,272,-75),Ph={pivot:new W(0,276,-75),dist:305,yaw:.04,pitch:.05};function Fh(e){let t=Math.sin(e*127.1+311.7)*43758.5453;return t-Math.floor(t)}function Ih(e){if(!e)return`他`;let t=e[0],n=t.charCodeAt(0),r=n>=12353&&n<=12438?String.fromCharCode(n+96):t;return`アイウエオァィゥェォ`.includes(r)?`ア`:`カキクケコガギグゲゴ`.includes(r)?`カ`:`サシスセソザジズゼゾ`.includes(r)?`サ`:`タチツテトダヂヅデド`.includes(r)?`タ`:`ナニヌネノ`.includes(r)?`ナ`:`ハヒフヘホバビブベボパピプペポ`.includes(r)?`ハ`:`マミムメモ`.includes(r)?`マ`:`ヤユヨャュョ`.includes(r)?`ヤ`:`ラリルレロ`.includes(r)?`ラ`:`ワヲン`.includes(r)?`ワ`:`他`}var Lh=[`ア`,`カ`,`サ`,`タ`,`ナ`,`ハ`,`マ`,`ヤ`,`ラ`,`ワ`,`他`],Rh={人:`人と体`,言:`言葉と心`,手:`手のはたらき`,水:`水・火・土・空`,木:`草木と生き物`,糸:`糸・衣・食`,宀:`家・道具・道`,一:`数・形・印`},zh={Core:`中心`,Common:`よく使う`,Extended:`広がり`,Rare:`まれ`},Bh=`
  <canvas id="gl-canvas"></canvas>
  <div class="cinema-vignette" aria-hidden="true"></div>
  <div id="world-overlay"></div>
  <div id="fractal-stage" class="is-hidden"><svg id="fractal-svg" xmlns="http://www.w3.org/2000/svg"></svg><div id="fractal-nodes"></div></div>
  <nav id="fractal-trail" class="fractal-trail is-hidden" aria-label="Exploration trail"></nav>
  <header class="hud-top">
    <nav class="hud-crumb" id="hud-crumb" aria-label="Location"></nav>
    <div class="hud-search-wrap" id="hud-search-wrap">
      <span class="search-ico" aria-hidden="true">⌕</span>
      <input id="search-input" type="text" placeholder="Search word, kanji, radical, or grammar…" autocomplete="off" spellcheck="false" />
      <kbd class="search-kbd">/</kbd>
      <div id="search-drop" class="search-drop is-hidden"></div>
    </div>
    <div class="hud-right">
      <div class="seg-pill" id="lens-seg"><button type="button" class="seg-btn is-active" data-lens="all">All</button><button type="button" class="seg-btn" data-lens="foundations">Foundations</button><button type="button" class="seg-btn" data-lens="mastery">Known</button></div>
      <div class="seg-pill" id="order-seg"><button type="button" class="seg-btn is-active" data-order="galaxy">Constellations</button><button type="button" class="seg-btn" data-order="sound">Sound</button><button type="button" class="seg-btn" data-order="depth">Depth</button></div>
      <button type="button" class="icon-pill" id="btn-readings">ふりがな</button>
      <button type="button" class="icon-pill" id="btn-audio" aria-pressed="false">♪ Sound</button>
      <button type="button" class="icon-pill is-gram-pill" id="btn-grammar">文 Grammar</button>
    </div>
  </header>
  <aside class="alt-rail" id="alt-rail" aria-label="Elevation">
    <button type="button" class="alt-btn" data-alt="sky"><span class="alt-lbl">Night Sky</span><span class="alt-kanji">宙</span></button>
    <div class="alt-line" aria-hidden="true"></div>
    <button type="button" class="alt-btn" data-alt="rooftops"><span class="alt-lbl">Rooftops</span><span class="alt-kanji">階</span></button>
    <div class="alt-line" aria-hidden="true"></div>
    <button type="button" class="alt-btn" data-alt="crossing"><span class="alt-lbl">Crossing</span><span class="alt-kanji">交</span></button>
    <div class="alt-line" aria-hidden="true"></div>
    <button type="button" class="alt-btn is-active" data-alt="street"><span class="alt-lbl">Alley</span><span class="alt-kanji">路</span></button>
  </aside>
  <aside class="depth-focus-rail is-hidden" id="depth-focus-rail" aria-label="Optical Depth Plane Focus"></aside>
  <div class="zone-bar is-hidden" id="zone-bar">
    <div class="zb-title" id="zb-title"></div>
    <div class="zb-seg" id="zb-order-seg">
      <button type="button" class="zb-btn is-active" data-zorder="fractal">✦ Fractal Galaxy</button>
      <button type="button" class="zb-btn" data-zorder="common">Depth Corridor</button>
      <button type="button" class="zb-btn" data-zorder="strokes">Stroke Planes</button>
      <button type="button" class="zb-btn" data-zorder="sound">読 Reading Scrolls</button>
    </div>
    <div class="zb-actions">
      <button type="button" class="zb-act" id="zb-part-btn">Radical</button>
      <button type="button" class="zb-act is-exit" id="zb-exit-btn">Return to Sky</button>
    </div>
  </div>
  <nav class="city-nav-dock" id="city-nav-dock" aria-label="Kyoto street exploration">
    <button type="button" class="city-nav-btn is-stroll" id="btn-city-stroll" aria-pressed="false">▶ Stroll</button>
    <button type="button" class="city-nav-btn" id="btn-sign-lift" hidden></button>
    <span class="city-nav-sep" aria-hidden="true"></span>
    <button type="button" class="city-nav-btn is-active" data-spot="street">路 Shops</button>
    <button type="button" class="city-nav-btn" data-spot="lane">灯 Lantern Lane</button>
    <button type="button" class="city-nav-btn" data-spot="crossing">交 Crossing</button>
    <button type="button" class="city-nav-btn" data-spot="shrine">⛩ Shrine</button>
    <button type="button" class="city-nav-btn" data-spot="rooftops">階 Roofs</button>
    <button type="button" class="city-nav-btn is-sky" data-spot="sky">宙 Sky</button>
  </nav>
  <button type="button" class="prox-cta is-hidden" id="prox-cta"></button>
  <div class="living-sentence-bar is-hidden" id="living-sentence-bar" role="status" aria-live="polite"></div>
  <div class="hud-whisper" id="hud-whisper"><span>Click the wet stone street to walk · Hover any sign to trace its kanji into the sky · Click any star to bloom its Fractal Galaxy</span></div>
`,Vh=[[`[data-alt="sky"] .alt-lbl`,`Night sky`,`夜空`],[`[data-alt="rooftops"] .alt-lbl`,`Rooftops`,`屋根の上`],[`[data-alt="crossing"] .alt-lbl`,`Crossing`,`交差点`],[`[data-alt="street"] .alt-lbl`,`Street`,`通り`],[`[data-spot="street"]`,`路 Shops`,`路 店の前`],[`[data-spot="lane"]`,`灯 Lantern lane`,`灯 提灯小路`],[`[data-spot="crossing"]`,`交 Crossing`,`交 交差点`],[`[data-spot="shrine"]`,`⛩ Shrine`,`⛩ 神社`],[`[data-spot="rooftops"]`,`階 Roofs`,`階 屋根の上`],[`[data-spot="sky"]`,`宙 Sky`,`宙 夜空`],[`[data-lens="all"]`,`All`,`すべて`],[`[data-lens="foundations"]`,`Basics`,`基本`],[`[data-lens="mastery"]`,`Known`,`覚えた字`],[`[data-order="galaxy"]`,`Families`,`仲間`],[`[data-order="sound"]`,`By sound`,`音`],[`[data-order="depth"]`,`By depth`,`深さ`],[`#btn-readings`,`ふりがな`,`ふりがな`],[`#btn-grammar`,`文 Grammar`,`文 文法`],[`#btn-audio`,`♪ Sound`,`♪ 音`],[`#btn-city-stroll`,`▶ Stroll`,`▶ 散歩`],[`#zb-part-btn`,`Its part`,`部首`],[`#zb-exit-btn`,`Back to the sky`,`空へ戻る`],[`[data-zorder="fractal"]`,`Words around`,`言葉`],[`[data-zorder="common"]`,`By depth`,`深さ`],[`[data-zorder="strokes"]`,`By strokes`,`画数`],[`[data-zorder="sound"]`,`By reading`,`読み`],[`#hud-whisper span`,`Swipe up for the kanji sky · Touch a sign to open its word · Touch the stones to walk`,`上へスワイプで漢字の空へ · 看板にふれると言葉が開く · 石畳にふれると歩く`]];function Hh(e,t={}){let n=!!t.standalone,r=new AbortController,a=r.signal,o=e||document.getElementById(`sky-app`);if(!o){let e=Error(`mountKyoto: missing host element`);return t.onFail?.(e),{ok:!1,ready:Promise.resolve(!1),destroy(){},setLook(){},setFront(){},setStudyState(){},textAt(){return null},wrap:null,S:{foot:0,view:{over:null}}}}let s=null,c=o;o.querySelector(`#gl-canvas`)||(s=document.createElement(`div`),s.className=`bunki-kyoto-wrap`,s.style.cssText=`position:absolute;inset:0;overflow:hidden;`,s.innerHTML=Bh,o.appendChild(s),c=s),c.style.setProperty(`--sky-deep`,`#04070f`),Zl(t.assetsBaseUrl);let l=t.lang===`ja`?`ja`:`en`,d=(e,t)=>l===`ja`?t:e,f=()=>l===`ja`,p=e=>f()&&/[A-Za-z]{2,}/.test(String(e||``))?``:String(e||``),m=null;function h(){if(c.dataset.lang=l,!n){for(let[e,t,n]of Vh)for(let r of c.querySelectorAll(e))r.textContent=d(t,n);for(let[e,t,n]of[[`#fractal-trail`,`The way you came`,`たどった道`],[`#hud-crumb`,`Where you are`,`今いる所`],[`#alt-rail`,`How high you stand`,`高さ`],[`#depth-focus-rail`,`Depth`,`深さ`],[`#city-nav-dock`,`Places in the street`,`町の場所`],[`#btn-audio`,`Sound of the street`,`町の音`],[`#btn-city-stroll`,`Stroll along the street`,`町を散歩する`]])c.querySelector(e)?.setAttribute(`aria-label`,d(t,n));c.querySelector(`#search-input`)?.setAttribute(`placeholder`,d(`Search word, kanji, radical, or grammar…`,`言葉・漢字・部首・文法をさがす…`)),m?.()}}h();let g=!1,_=kp({wrap:c,say:d,paused:()=>g||t.paused?.(),request:t.playSkyRecording});document.addEventListener(`visibilitychange`,()=>{document.hidden&&_.retire()},{signal:a}),window.addEventListener(`pagehide`,_.retire,{signal:a});let v=0,y=0,b=0,x=null,S=null,C=null,w=null,T=null,E=null,D=null,O=null,k=null,A=null,j=null,M=null,N=null,P=null,te=null,ne=Array.isArray(t.front)?t.front:null,F=null,re=null,ie=null,ae=null,oe=new Promise(e=>{ae=e}),I={geos:new Set,mats:new Set,texs:new Set},L={foot:0,view:{over:null},ready:!1},R={ok:!0,ready:oe,wrap:c,S:L,setLook(e){c.dataset.look=e||`hokusai`,c.style.setProperty(`--sky-deep`,e===`sumi`?`#07080b`:`#04070f`)},setFront(e){ne=Array.isArray(e)?e:[],F&&F(ne)},setLang(e){_.retire(),l=e===`ja`?`ja`:`en`,h()},setStudyState(e){re&&re(e)},textAt(e,t){return ie?ie(e,t):null},openKanji(e,t){return!j||!L.ready||g||!R.ok?!1:j.openKanji(e,t)},openWord(e,t,n){return!j||!L.ready||g||!R.ok?!1:j.openWord(e,t,n)},destroy(){if(!g){if(g=!0,_.retire(),A=null,R.ok=!1,ae?.(!1),v&&=(cancelAnimationFrame(v),0),y&&=(clearTimeout(y),0),b&&=(clearTimeout(b),0),r.abort(),x&&=(x.disconnect(),null),te){try{te.dispose()}catch{}te=null}N&&=(N.destroy(),null),k&&=(k.destroy(),null),j?.destroy(),j=null,M&&=(M.destroy(),null),P&&=(P.destroy(),null),D&&=(D.dispose(),null);for(let e of I.geos)e.dispose();for(let e of I.mats)e.dispose();for(let e of I.texs)e.dispose();if(I.geos.clear(),I.mats.clear(),I.texs.clear(),T&&=(T.dispose(),null),E&&=(E.dispose(),null),w&&=(w.dispose(),null),C){try{C.dispose()}catch{}C=null}if(O&&=(O.root.removeFromParent(),O.dispose(),null),S){try{S.dispose(),S.forceContextLoss?.()}catch{}S=null}s&&s.parentNode&&s.remove(),window.__SKY_LAB__&&window.__SKY_LAB__._api===R&&delete window.__SKY_LAB__}}},z={order:`galaxy`,lens:`all`,panSpeed:1.05,orbitSpeed:1,zoomSpeed:1.12,damping:10,kanjiScale:2.42,wordRange:205,nebulaIntensity:.8,spiritOpacity:.78,threadOpacity:.9,goldGlow:1.08,starfieldGlow:.92,bloomStrength:.18,bloomRadius:.4,bloomThreshold:.88,fogFar:1420,ambientDrift:!1};function se(){let e=c.getBoundingClientRect();return{left:e.left,top:e.top,width:Math.max(1,e.width||window.innerWidth),height:Math.max(1,e.height||window.innerHeight)}}function ce(){let e=se();return{w:e.width,h:e.height}}let B=e=>c.querySelector(e);async function le(){let e=Promise.race([Promise.allSettled([document.fonts?.ready,...document.fonts?[`"Yuji Syuku"`,`"Shippori Mincho B1"`].map(e=>document.fonts.load(`500 40px ${e}`,`きくこさしじってとゃやょん京人付伝内処刺刻劇動化医受古名味和喫器堂場売子学定寺局山工店彫扇文方旅書本案楽樽機水泉温灯物珈琲画着社祝神箋紅純統絵織美職自芸茶菓菰蕎薬行術販身車軽道都酒院陶電青音食館駅麦`)):[]]),new Promise(e=>setTimeout(e,1800))]),[r,o]=await Promise.all([ju(t,a),Ep(a,I.texs),e]);if(g||!o)return;let{realms:s,constellations:l,stars:h,wordsOf:oe,kanjiRows:le,wordRows:ue,parts:de,soundSeries:fe,soundByKanji:pe,kanaWords:V,radMasks:me,radGrid:he,familyTitles:ge,wordByText:_e,kanjiByChar:ve,semByWord:ye,sentences:be,articles:xe,sentByWord:Se,grammarList:Ce,partToKanji:we,partIdxByChar:Te,livingSentences:Ee,livingByKanji:De,nearData:Oe,ijiDokunData:ke,hideWordSet:Ae}=r,je=n?Eh():new Set,Me=new Set;P=Op();let{realmRecords:Ne,constsByRealm:Pe,constRecords:Fe,constByKey:Ie,majorConstIndices:Le,constWordScore:Re,soundSeriesMeta:ze,starRecords:G,starsByConst:Be,floatingWords:Ve}=Pp({realms:s,constellations:l,stars:h,wordsOf:oe,kanjiRows:le,wordRows:ue,parts:de,soundSeries:fe,soundByKanji:pe,kanaWords:V,grammarList:Ce,familyTitles:ge,wordByText:_e,knownKanjiSet:je,fragileKanjiSet:Me,skyOrigin:Nh}),He=B(`#gl-canvas`);S=new yl({canvas:He,antialias:!0,powerPreference:`high-performance`});let Ue=ce(),We=Math.min(window.devicePixelRatio||1,2);S.setPixelRatio(We),S.setSize(Ue.w,Ue.h,!1),S.toneMapping=4,S.toneMappingExposure=1.06,He.addEventListener(`webglcontextlost`,e=>{e.preventDefault(),g||(b=window.setTimeout(()=>{g||(R.ok=!1,t.onFail?.(Error(`Bunki Kyoto Cosmos: WebGL context lost`)))},1200))},{signal:a}),He.addEventListener(`webglcontextrestored`,()=>{b&&=(clearTimeout(b),0)},{signal:a});let Ge=new zt;O=om(Ne),Ge.add(O.root),E=Jl(S),Ge.environment=E.texture;let K=new ja(44,Ue.w/Ue.h,.35,3600),Ke=.42;T=new et(Math.max(256,Math.floor(Ue.w*We*Ke)),Math.max(256,Math.floor(Ue.h*We*Ke)),{minFilter:i,magFilter:i});let qe=K.clone();qe.layers.set(1);let Je=new W,Ye=new W;w=new et(Math.max(1,Math.floor(Ue.w*We)),Math.max(1,Math.floor(Ue.h*We)),{type:u,samples:4}),C=new Ol(S,w),C.setPixelRatio(We),C.setSize(Ue.w,Ue.h),C.addPass(new kl(Ge,K));let Xe=new jl(new U(Ue.w,Ue.h),z.bloomStrength,z.bloomRadius,z.bloomThreshold);C.addPass(Xe),C.addPass(new Nl);let Ze=null,Qe=null,$e=null,tt=null,nt=null,rt=null;M=qu(He,K,z,{getHostRect:se,stageEl:c,getZoneConstraint:()=>Ze?Ze():null,onZoneZoomOut:()=>{Qe&&Qe()},resolveWorldCollision:(e,t,n)=>nt?nt(e,t,n):!1,onStrollChange:e=>{rt&&rt(e)},getPinchAnchor:(e,t,n)=>$e?$e(e,t,n):null,onPinchThrough:e=>{tt&&tt(e)},skyHome:Ph.pivot,isWorldOpen:()=>!!(N&&N.isOpen&&N.isOpen())}),M.state.pivot.copy(Oh.pivot),M.state.tPivot.copy(Oh.pivot),M.state.dist=M.state.tDist=Oh.dist,M.state.yaw=M.state.tYaw=Oh.yaw,M.state.pitch=M.state.tPitch=Oh.pitch;let it=nu(),at=new Ai(2e3,48,32);I.geos.add(at),I.mats.add(it);let ot=new Y(at,it);ot.layers.enable(1),Ge.add(ot),D=Dp({wordByText:_e,wordRows:ue,kanjiByChar:ve,starRecords:G,prepared:o});for(let e of Object.values(o))for(let t of Object.values(e))I.texs.delete(t);o=null,nt=(e,t,n)=>D.colliders.resolvePoint(e,t,n),D.streetMat.uniforms.uReflTex.value=T.texture,D.streetMat.uniforms.uHasRefl.value=1,D.updateSignMastery(je,Me),Ge.add(D.group);let st=28e3,ct=new Pn,lt=new Float32Array(st*3),ut=new Float32Array(st),dt=new Float32Array(st),ft=new Float32Array(st*3),pt=new Float32Array(st),mt=new Float32Array(st),ht=new q(`#f2ba66`),gt=new q(`#e67a58`),_t=new q(`#eee8db`),vt=new q(`#86a5d6`),yt=new q;for(let e=0;e<st;e++){if(e<1600)lt[e*3+0]=(Math.random()-.5)*145,lt[e*3+1]=Math.random()*185,lt[e*3+2]=-68+(Math.random()-.5)*220,ut[e]=1+Math.random()*1.8,yt.copy(Math.random()<.72?ht:gt).lerp(_t,Math.random()*.25),ft[e*3+0]=yt.r,ft[e*3+1]=yt.g,ft[e*3+2]=yt.b,pt[e]=.28+Math.random()*.5,mt[e]=1;else if(e<16500){let t=e%Ne.length,n=Ne[t],r=Ne[(t+1)%Ne.length],i=Math.random(),a=(Math.random()-.5+Math.random()-.5+Math.random()-.5)*86,o=(Math.random()-.5+Math.random()-.5+Math.random()-.5)*64,s=(Math.random()-.5+Math.random()-.5)*145,c=n.center.x+(r.center.x-n.center.x)*i+a,l=n.center.y+(r.center.y-n.center.y)*i+o,u=n.center.z+(r.center.z-n.center.z)*i+s;lt[e*3+0]=c,lt[e*3+1]=Math.max(136,l),lt[e*3+2]=u;let d=Math.random();d<.74?(ut[e]=.72+Math.random()*.68,pt[e]=.24+Math.random()*.28):d<.94?(ut[e]=1.08+Math.random()*.76,pt[e]=.5+Math.random()*.34):(ut[e]=1.55+Math.random()*.85,pt[e]=.82+Math.random()*.24);let f=Math.exp(-(a*a+o*o)/4200);yt.copy(n.color).lerp(r.color,i).lerp(_t,.56).lerp(ht,f*.36),ft[e*3+0]=yt.r,ft[e*3+1]=yt.g,ft[e*3+2]=yt.b,mt[e]=0}else if(e<22e3)lt[e*3+0]=Nh.x+(Math.random()-.5)*1020,lt[e*3+1]=130+Math.random()*440,lt[e*3+2]=Nh.z+(Math.random()-.5)*1020,ut[e]=1+Math.random()*1.5,yt.copy(Math.random()<.36?ht:vt).lerp(_t,.32),ft[e*3+0]=yt.r,ft[e*3+1]=yt.g,ft[e*3+2]=yt.b,pt[e]=.2+Math.random()*.44,mt[e]=2;else{let t=Math.random()*xh,n=.08+Math.random()**.72*(Math.PI*.46),r=680+Math.random()*880;lt[e*3+0]=Math.cos(t)*Math.cos(n)*r,lt[e*3+1]=Math.sin(n)*r,lt[e*3+2]=Math.sin(t)*Math.cos(n)*r-60;let i=Math.random()<.14;ut[e]=i?1.4+Math.random()*1:.7+Math.random()*.85,yt.copy(i?_t:vt).lerp(ht,Math.random()*.24),ft[e*3+0]=yt.r,ft[e*3+1]=yt.g,ft[e*3+2]=yt.b,pt[e]=i?.68+Math.random()*.34:.18+Math.random()*.36,mt[e]=0}dt[e]=Math.random()}ct.setAttribute(`position`,new yn(lt,3)),ct.setAttribute(`aSize`,new yn(ut,1)),ct.setAttribute(`aPhase`,new yn(dt,1)),ct.setAttribute(`aColor`,new yn(ft,3)),ct.setAttribute(`aMag`,new yn(pt,1)),ct.setAttribute(`aKind`,new yn(mt,1));let bt=iu();I.geos.add(ct),I.mats.add(bt),Ge.add(new ai(ct,bt));let xt=new ki(1,1),St=new La;St.index=xt.index,St.attributes.position=xt.attributes.position,St.attributes.uv=xt.attributes.uv,xt.dispose();let Ct=new Float32Array(192),wt=new Float32Array(192),Tt=new Float32Array(64),Et=new Float32Array(64),Dt=new Float32Array(64);for(let e=0;e<64;e++){if(e<16){let t=e/16*xh+Fh(e*7)*.3,n=45+Fh(e*11)*235;Ct[e*3+0]=Math.cos(t)*n,Ct[e*3+1]=48+Fh(e*13)*44,Ct[e*3+2]=-72+Math.sin(t)*n;let r=e%3==0;wt[e*3+0]=r?.52:.14,wt[e*3+1]=r?.34:.25,wt[e*3+2]=r?.2:.48,Tt[e]=135+Fh(e*17)*90,Dt[e]=.58}else{let t=Math.floor((e-16)/6)%Ne.length,n=(e-16)%6,r=Ne[t],i=n/6*xh+Fh(e*19)*.65,a=n===0?12:38+Fh(e*23)*62;Ct[e*3+0]=r.center.x+Math.cos(i)*a*1.15,Ct[e*3+1]=r.center.y+Math.sin(i)*a*.72,Ct[e*3+2]=r.center.z-28-n*10,yt.copy(r.color).lerp(new q(`#132c52`),.28),wt[e*3+0]=yt.r,wt[e*3+1]=yt.g,wt[e*3+2]=yt.b,Tt[e]=n===0?225:140+Fh(e*31)*75,Dt[e]=n===0?1.15:.82}Et[e]=Fh(e*37)}St.setAttribute(`aWorldPos`,new Er(Ct,3)),St.setAttribute(`aColor`,new Er(wt,3)),St.setAttribute(`aSize`,new Er(Tt,1)),St.setAttribute(`aSeed`,new Er(Et,1)),St.setAttribute(`aBoost`,new Er(Dt,1)),St.instanceCount=64;let Ot=ru();I.geos.add(St),I.mats.add(Ot);let kt=new Y(St,Ot);kt.frustumCulled=!1,Ge.add(kt);let At=new Float32Array(G.length*3),jt=new Float32Array(G.length),Mt=new Float32Array(G.length*3),Nt=new Float32Array(G.length*3),Pt=new Float32Array(G.length),Ft=new Float32Array(G.length),It=new Float32Array(G.length),Lt=new q(`#d2e4fa`),Rt=new q(`#ece5d5`),Bt=new q(`#f2d084`),Vt=new q(`#eca05e`);for(let e=0;e<G.length;e++){let t=G[e],n=Fe[t.constIdx];At[e*3+0]=t.posGalaxy.x,At[e*3+1]=t.posGalaxy.y,At[e*3+2]=t.posGalaxy.z;let r=t.ch===n?.key||t.ch===n?.carryForm,i=n?.isMajor&&(t.role===0||r)?2:t.role===0||n?.isMajor?1:0;jt[e]=i;let a=Fh(e*29+13),o=r?Bt:a<.34?Lt:a<.72?Rt:a<.92?Bt:Vt;Mt[e*3+0]=o.r,Mt[e*3+1]=o.g,Mt[e*3+2]=o.b;let s=n?n.realmColor:Lt;Nt[e*3+0]=s.r,Nt[e*3+1]=s.g,Nt[e*3+2]=s.b,Pt[e]=Fh(e*41),Ft[e]=t.isKnown,It[e]=t.constIdx}let Ht=new Pn,Ut=new yn(At,3),Wt=new yn(Ft,1);Ht.setAttribute(`position`,Ut),Ht.setAttribute(`aTier`,new yn(jt,1)),Ht.setAttribute(`aCoreCol`,new yn(Mt,3)),Ht.setAttribute(`aRealmCol`,new yn(Nt,3)),Ht.setAttribute(`aPhase`,new yn(Pt,1)),Ht.setAttribute(`aKnown`,Wt),Ht.setAttribute(`aConstIdx`,new yn(It,1));let Gt=au();I.geos.add(Ht),I.mats.add(Gt);let Kt=new ai(Ht,Gt);Kt.frustumCulled=!1,Ge.add(Kt);let qt=[],Jt=[],Yt=[],Xt=[],Zt=[],Qt=[],$t=[],en=[],tn=0;function nn(e,t,n,r){if(e.length<2)return;let i=new Si(e),a=Ch((e.length-1)*4,5,24),o=i.getPoints(a),s=tn;for(let e=0;e<o.length;e++){let i=o[e],a=o[Math.max(0,e-1)],c=o[Math.min(o.length-1,e+1)],l=e<o.length-1?c:i.clone().add(i.clone().sub(a)),u=e/Math.max(1,o.length-1);for(let e of[-1,1])qt.push(i.x,i.y,i.z),Jt.push(l.x,l.y,l.z),Yt.push(e),Xt.push(u),Zt.push(+!!t),Qt.push(n.r,n.g,n.b),$t.push(r),tn++;if(e<o.length-1){let t=s+e*2;en.push(t,t+1,t+2,t+1,t+3,t+2)}}}for(let e of Fe){let t=e.isMajor?8:5.8,n=e.figure;if(Array.isArray(n)&&n.length>0)for(let r of n){if(!Array.isArray(r)||r.length<2)continue;let n=[];for(let i of r){let[r,a,o]=i;if(o!=null&&o>=0&&G[o]&&G[o].constIdx===e.i)n.push(G[o].posGalaxy.clone());else{let i=r-e.at[0],o=a-e.at[1];n.push(new W(e.center.x+i*t,e.center.y+o*t,e.center.z))}}let i=e.figBox||={x0:1/0,x1:-1/0,y0:1/0,y1:-1/0};for(let e of n)i.x0=Math.min(i.x0,e.x),i.x1=Math.max(i.x1,e.x),i.y0=Math.min(i.y0,e.y),i.y1=Math.max(i.y1,e.y);let a=[n[0]],o=e.isMajor?52:36;for(let t=1;t<n.length;t++)n[t].distanceTo(n[t-1])>o?(a.length>=2&&nn(a,e.isMajor,e.realmColor,e.i),a=[n[t]]):a.push(n[t]);a.length>=2&&nn(a,e.isMajor,e.realmColor,e.i)}else{let t=(Be[e.i]||[]).slice(0,e.isMajor?8:4);t.length>=2&&nn(t.map(e=>e.posGalaxy),e.isMajor,e.realmColor,e.i)}}let rn=new Pn;rn.setAttribute(`position`,new Sn(qt,3)),rn.setAttribute(`aOther`,new Sn(Jt,3)),rn.setAttribute(`aSide`,new Sn(Yt,1)),rn.setAttribute(`aT`,new Sn(Xt,1)),rn.setAttribute(`aMajor`,new Sn(Zt,1)),rn.setAttribute(`aColor`,new Sn(Qt,3)),rn.setAttribute(`aConstIdx`,new Sn($t,1)),rn.setIndex(en);let an=ou();an.uniforms.uResolution.value.set(Ue.w*We,Ue.h*We),an.uniforms.uPixelRatio.value=We,I.geos.add(rn),I.mats.add(an);let on=new Y(rn,an);on.frustumCulled=!1,Ge.add(on);let sn=new Float32Array(1344),cn=new Float32Array(448),ln=new Pn;ln.setAttribute(`position`,new yn(sn,3)),ln.setAttribute(`aT`,new yn(cn,1)),ln.setDrawRange(0,0);let un=uu();I.geos.add(ln),I.mats.add(un);let dn=new $r(ln,un);dn.frustumCulled=!1,Ge.add(dn);let fn=``,pn=0,mn=0,hn=0;function gn(e,t=0){if(!e){performance.now()>hn&&(pn=0);return}let n=`${e.text}:${e.pos.x.toFixed(1)}:${e.pos.z.toFixed(1)}`;if(t>0&&(hn=performance.now()+t),n===fn&&pn>.5)return;fn=n;let r=[...e.text].filter(e=>ve.has(e)).slice(0,4);if(!r.length){pn=0;return}let i=0;r.forEach((t,n)=>{let r=G[ve.get(t)];if(!r)return;let a=e.pos.clone(),o=r.pos.clone(),s=new Di(a,new W(a.x*.35+o.x*.65+(n%2==0?-18:18),Math.max(a.y+85,(a.y+o.y)*.56),a.z*.55+o.z*.45),o).getPoints(56);for(let e=0;e<56;e++)sn[i*3+0]=s[e].x,sn[i*3+1]=s[e].y,sn[i*3+2]=s[e].z,cn[i]=e/56,i++,sn[i*3+0]=s[e+1].x,sn[i*3+1]=s[e+1].y,sn[i*3+2]=s[e+1].z,cn[i]=(e+1)/56,i++}),ln.attributes.position.needsUpdate=!0,ln.attributes.aT.needsUpdate=!0,ln.setDrawRange(0,i),mn=.05,pn=.94}let _n=new Float32Array(1920),vn=new Float32Array(640),bn=new Pn;bn.setAttribute(`position`,new yn(_n,3)),bn.setAttribute(`aT`,new yn(vn,1)),bn.setDrawRange(0,0);let xn=du();I.geos.add(bn),I.mats.add(xn);let Cn=new $r(bn,xn);Cn.frustumCulled=!1,Ge.add(Cn);let wn={active:null,cooldownUntil:0,lastPickIdx:-1},Tn=B(`#living-sentence-bar`);function En(e=2e4){wn.active&&(_.retire(),wn.active=null,wn.cooldownUntil=performance.now()+e,xn.uniforms.uOpacity.value=0,bn.setDrawRange(0,0),Tn&&Tn.classList.add(`is-hidden`))}function Dn(e){if(!e||!e.seq||e.seq.length<2)return!1;let t=e.seq.map(e=>G[e.ki]?.pos).filter(Boolean);if(t.length<2)return!1;let n=Math.min(t.length-1,9),r=0,i=n*32;for(let e=0;e<n;e++){let n=t[e],a=t[e+1],o=n.clone().lerp(a,.5);o.y+=Math.min(28,n.distanceTo(a)*.16);let s=new Di(n,o,a).getPoints(32);for(let t=0;t<32;t++){let n=(e*32+t)/i,a=(e*32+t+1)/i;_n[r*3+0]=s[t].x,_n[r*3+1]=s[t].y,_n[r*3+2]=s[t].z,vn[r]=n,r++,_n[r*3+0]=s[t+1].x,_n[r*3+1]=s[t+1].y,_n[r*3+2]=s[t+1].z,vn[r]=a,r++}}bn.attributes.position.needsUpdate=!0,bn.attributes.aT.needsUpdate=!0,bn.setDrawRange(0,r);let a=Math.max(4800,e.seq.length*1450);return wn.active={entry:e,startedAt:performance.now(),durMs:a,stepIdx:0},kn(e,0),!0}let On=null;function kn(e,t){if(!Tn)return;let n=new Set(e.seq.slice(0,t+1).map(e=>e.charIndex)),r=e.seq[t]?.charIndex??-1,i=e.focus;if(On===e&&t>0&&Tn.querySelector(`[data-sky-at]`)){for(let e of Tn.querySelectorAll(`[data-sky-at]`)){let t=Number(e.dataset.skyAt),i=t+e.textContent.length;e.classList.toggle(`is-cur`,t<=r&&r<i),e.classList.toggle(`is-lit`,[...n].some(e=>t<=e&&e<i))}return}let a=[],o=e.jaText,s=e=>String.fromCodePoint(o.codePointAt(e)),c=(e,t)=>`<span data-sky-at="${t}" class="ls-kana${n.has(t)?` is-lit`:``}">${Th(e)}</span>`,l=0;for(;l<o.length;){if(i&&l===i.start){let e=``;for(let t of i.text){let i=ve.get(t);if(i!=null&&G[i]?.ch===t){let a=k?.heldKi===i,o=n.has(l);e+=`<button type="button" data-sky-at="${l}" data-sky-letter data-ls-k="${i}" class="ls-kanji${a?` is-carried`:``}${o?` is-lit`:``}${l===r?` is-cur`:``}">${Th(t)}</button>`}else e+=c(t,l);l+=t.length}a.push({t:i.text,html:e});continue}let e=!1,t=i&&l<i.start?i.start:o.length,u=[];for(let e=l;e<t&&u.length<3;)e+=s(e).length,u.push(e);for(let i of u.slice(1).reverse()){let s=i-l;if(l+s<=t){let t=o.slice(l,l+s);if(/\p{Script=Han}/u.test(t)&&_e.has(t)){let i=_e.get(t);if(Ae?.has(i)||ue[i]?.[0]!==t)continue;let o=Array.from({length:s},(e,t)=>n.has(l+t)).some(Boolean),c=Array.from({length:s},(e,t)=>l+t===r).some(Boolean);a.push({t,html:`<button type="button" data-sky-at="${l}" class="ls-word${o?` is-lit`:``}${c?` is-cur`:``}" data-ls-w="${i}">${Th(t)}</button>`}),l+=s,e=!0;break}}}if(!e){let e=s(l),t=ve.get(e),i=n.has(l),o=l===r;t!=null&&G[t]?.ch===e?a.push({t:e,html:`<button type="button" data-sky-at="${l}" class="ls-kanji${i?` is-lit`:``}${o?` is-cur`:``}" data-ls-k="${t}">${Th(e)}</button>`}):a.push({t:e,html:c(e,l)}),l+=e.length}}let u=e.artId>=0?xe.get(e.artId):null,m=u?p(u[2])||p(u[1]):d(`From the corpus`,`例文`);Tn.innerHTML=`
        <div class="ls-ja">${Yd(a)}</div>
        <div class="ls-foot">
          ${e.enText&&!f()?`<span class="ls-en">${Th(e.enText)}</span>`:`<span class="ls-en">${Th(m)}</span>`}
          <button type="button" class="ls-btn" data-ls-speak data-ear-own aria-label="${d(`Listen to the sentence`,`文を聞く`)}">♪</button>
          <button type="button" class="ls-btn" data-ls-close aria-label="${d(`Close`,`閉じる`)}">×</button>
        </div>
      `,On=e,Tn.classList.remove(`is-hidden`)}Tn?.addEventListener(`click`,e=>{if(e.stopPropagation(),e.target.closest(`[data-ls-close]`)){di()||En(24e3);return}let t=e.target.closest(`[data-ls-speak]`);if(t&&wn.active&&On===wn.active.entry){_.listen(e,t,{kind:`sentence`,text:On.jaText,word:`sentence`});return}let n=e.target.closest(`[data-ls-w]`);if(n){let e=Number(n.dataset.lsW);if(A){di({kind:`w`,id:e});return}En(14e3),N.open(`w`,e);return}let r=e.target.closest(`[data-ls-k]`);if(r){let e=Number(r.dataset.lsK);if(A){let t=A.route.sentence;di({kind:`k`,id:e,source:t&&wn.active?.entry===t&&On===t&&r.hasAttribute(`data-sky-letter`)&&r.hasAttribute(`data-sky-at`)&&Tn.contains(r)?{sentence:t,at:Number(r.dataset.skyAt),ch:r.textContent,reading:ue[t.focus.wi][1]}:null});return}En(14e3),N.open(`k`,e)}},{signal:a});function An(e=-1,t=0){return e>=0?of(e,t,{wordRows:ue,sentByWord:Se,sentences:be,starRecords:G,kanjiByChar:ve,hideWordSet:Ae})?.sentence??null:Ee.length?(wn.lastPickIdx=(wn.lastPickIdx+1)%Ee.length,Ee[wn.lastPickIdx]):null}let jn=new Pn;jn.setAttribute(`position`,new yn(new Float32Array(6),3));let Mn=new Vr({color:new q(`#86a5d6`),transparent:!0,opacity:0,depthWrite:!1,blending:2});I.geos.add(jn),I.mats.add(Mn);let Nn=new $r(jn,Mn);Nn.frustumCulled=!1,Ge.add(Nn);let Fn=gu(Fe),In=new ki(1,1),Ln=new La;Ln.index=In.index,Ln.attributes.position=In.attributes.position,Ln.attributes.uv=In.attributes.uv,In.dispose();let Rn=new Float32Array(Fe.length*3),zn=new Float32Array(Fe.length*3),Bn=new Float32Array(Fe.length),Vn=new Float32Array(Fe.length),Un=new Float32Array(Fe.length);for(let e=0;e<Fe.length;e++){let t=Fe[e];Rn[e*3+0]=t.center.x,Rn[e*3+1]=t.center.y,Rn[e*3+2]=t.center.z-14,zn[e*3+0]=t.realmColor.r,zn[e*3+1]=t.realmColor.g,zn[e*3+2]=t.realmColor.b,Bn[e]=t.isMajor?t.radius3D*2.2:t.radius3D*1.65,Vn[e]=t.i,Un[e]=t.isMajor?1:Ch(Math.sqrt(t.n)/10.5,.18,.62)}Ln.setAttribute(`aUvRect`,new Er(Fn.uvRects,4)),Ln.setAttribute(`aWorldPos`,new Er(Rn,3)),Ln.setAttribute(`aColor`,new Er(zn,3)),Ln.setAttribute(`aSize`,new Er(Bn,1)),Ln.setAttribute(`aConstIdx`,new Er(Vn,1)),Ln.setAttribute(`aWeight`,new Er(Un,1)),Ln.instanceCount=Fe.length;let Wn=lu(Fn.texture);I.geos.add(Ln),I.mats.add(Wn),I.texs.add(Fn.texture);let Gn=new Y(Ln,Wn);Gn.frustumCulled=!1,Ge.add(Gn);let Kn=mu(le),qn=new ki(1,1),Jn=new La;Jn.index=qn.index,Jn.attributes.position=qn.attributes.position,Jn.attributes.uv=qn.attributes.uv,qn.dispose();let Yn=new Float32Array(G.length*4),Xn=new Float32Array(G.length*3),Zn=new Float32Array(G.length*2);for(let e=0;e<G.length;e++){let t=G[e];Yn[e*4+0]=e,Yn[e*4+1]=t.constIdx,Yn[e*4+2]=t.masteryStage,Yn[e*4+3]=t.baseScale,Xn[e*3+0]=t.pos.x,Xn[e*3+1]=t.pos.y,Xn[e*3+2]=t.pos.z,Zn[e*2+0]=t.role===0?0:1,Zn[e*2+1]=t.isFoundational}let Qn=new Er(Xn,3),$n=new Er(Yn,4);Jn.setAttribute(`aUvRect`,new Er(Kn.uvRects,4)),Jn.setAttribute(`aMeta`,$n),Jn.setAttribute(`aWorldPos`,Qn),Jn.setAttribute(`aRoles`,new Er(Zn,2)),Jn.instanceCount=G.length;let er=su(Kn.texture);I.geos.add(Jn),I.mats.add(er),I.texs.add(Kn.texture);let tr=new Y(Jn,er);tr.frustumCulled=!1,Ge.add(tr);let nr=hu(Ve),rr=new ki(1,1),ir=new La;ir.index=rr.index,ir.attributes.position=rr.attributes.position,ir.attributes.uv=rr.attributes.uv,rr.dispose();let ar=new Float32Array(nr.count*3),or=new Float32Array(nr.count*4);for(let e=0;e<nr.count;e++){let t=Ve[e];ar[e*3+0]=t.pos.x,ar[e*3+1]=t.pos.y,ar[e*3+2]=t.pos.z,or[e*4+0]=t.scaleH*nr.aspect,or[e*4+1]=t.scaleH,or[e*4+2]=t.kind,or[e*4+3]=t.constIdx}let sr=new Er(ar,3);ir.setAttribute(`aUvRect`,new Er(nr.uvRects,4)),ir.setAttribute(`aWorldPos`,sr),ir.setAttribute(`aMeta`,new Er(or,4));let cr=new Float32Array(nr.count).fill(1),lr=new Er(cr,1);lr.setUsage(ee),ir.setAttribute(`aShow`,lr),ir.instanceCount=nr.count;let ur=Ve.map((e,t)=>({fw:e,i:t,on:!1,sx:0,sy:0,hw:0,hh:0,d:0,p:new W})).filter(e=>e.i<nr.count&&e.fw.constIdx===-2&&e.fw.basePos);for(let e of ur)cr[e.i]=0;let dr=new W;function fr(e,t,n){let r=K.position,i=e.x-r.x,a=e.y-r.y,o=e.z-r.z;if(r.y<11){let t=(Math.sign(i)*3.9-r.x)/(i||1e-6);if(Math.abs(e.x)>3.9&&t>0&&t<1){let e=r.z+o*t;if(e>-42&&e<27&&r.y+a*t<12.2)return!0}if(r.z>-78&&e.z<-78){let e=r.y+a*((-78-r.z)/o);if(e>9&&e<20)return!0}}for(let[e,s]of D.poles){let c=(s-r.z)/(o||1e-6);if(c>0&&c<1&&r.y+(a-n)*c<11&&Math.abs(r.x+i*c-e)<Math.max(.35+.02*Math.abs(s-r.z),.25+t*c))return!0}for(let[e,t,n,s,c]of D.skyline){let l=0,u=1,d=(e-r.x)/(i||1e-6),f=(t-r.x)/(i||1e-6);l=Math.max(l,Math.min(d,f)),u=Math.min(u,Math.max(d,f));let p=(s-r.z)/(o||1e-6),m=(c-r.z)/(o||1e-6);if(l=Math.max(l,Math.min(p,m)),u=Math.min(u,Math.max(p,m)),l<u&&Math.min(r.y+a*l,r.y+a*u)<n)return!0}return!1}function pr(e,t,n,r,i){if(K.position.y>420||J.activeZone>=0)return;let a=r*.5/Math.tan(H.degToRad(K.fov*.5)),o=Jr(n,r),s=o.boxes.map(e=>({sx:e.x,sy:e.y,hw:e.hw,hh:e.hh}));for(let t of ur){if(tu(t.fw.basePos,e,t.p),dr.copy(t.p).applyMatrix4(K.matrixWorldInverse),t.d=-dr.z,t.out=t.d<4||t.d>340,t.out)continue;let i=t.fw.scaleH*Math.min(1,t.d*.048/t.fw.scaleH)/t.d*a;dr.applyMatrix4(K.projectionMatrix),t.sx=(dr.x*.5+.5)*n,t.sy=(-dr.y*.5+.5)*r,t.hw=i*.5*Math.max(1,[...t.fw.text].length)+12,t.hh=i*.5+10,t.out=t.sx<-60||t.sx>n+60||t.sy<-40||t.sy>r+40}ur.sort((e,t)=>t.on-e.on||e.d-t.d);let c=i?1:1-Math.exp(-t*5),l=i?1:1-Math.exp(-t*14),u=ur.filter(e=>!e.out&&!e.on&&cr[e.i]>.06),d=!1;for(let e of ur){if(!e.out){let t=t=>t===e||Math.abs(t.sx-e.sx)>t.hw+e.hw||Math.abs(t.sy-e.sy)>t.hh+e.hh,r=e.d/a;e.on=e.sy-e.hh>o.top&&e.sx-e.hw>-10&&e.sx+e.hw<n+10&&!fr(e.p,(e.hw-12)*r,(e.hh-10)*r)&&s.every(t)&&(e.on||u.every(t)),e.on&&s.push(e)}let t=cr[e.i],r=e.out?+!!e.on:t+(+!!e.on-t)*(e.on?c:l);Math.abs(r-t)>.002&&(cr[e.i]=r,d=!0)}d&&(lr.needsUpdate=!0)}let mr=cu(nr.texture);I.geos.add(ir),I.mats.add(mr),I.texs.add(nr.texture);let hr=new Y(ir,mr);hr.frustumCulled=!1,Ge.add(hr);function gr(e=n){for(let e=0;e<G.length;e++){let t=G[e],n=je.has(t.ch)?1:Me.has(t.ch)?.5:0;t.masteryStage=n,t.isKnown=+(n>=.75),Yn[e*4+2]=n,Ft[e]=t.isKnown}$n.needsUpdate=!0,Wt.needsUpdate=!0,D.updateSignMastery(je,Me),e&&Dh(je)}F=e=>{if(!n){je.clear(),Me.clear();for(let t of e||[]){let e=Array.isArray(t)?t[0]:String(t||``),n=Array.isArray(t)?!!t[1]:!1;for(let t of e)Sh.test(t)&&(n?Me.add(t):je.add(t))}for(let e of je)Me.delete(e);gr(!1)}},ne&&!n&&F(ne);let J={activeZone:-1,zoneOrder:`fractal`,zoneFocusKi:-1,zoneBlend:0,focusBlend:0,focusedKi:-1,hoveredKi:-1,hoveredConstIdx:-1,proxConstIdx:-1,morphing:!1,hasInteracted:!1,zoneLabels:[],zonePlanes:[],fractalSatellites:[],activePlaneIdx:0,altitudeTier:`street`,showStreetReadings:!1,focalDist:84,targetFocalDist:84,lastClickedSign:null,preZoneCam:null},_r=B(`#dock-corpus`);_r&&(_r.textContent=`${G.length.toLocaleString()} kanji · ${ue.length.toLocaleString()} words · ${Fe.length} constellations · ${Ce.length} particles · ${D.signTargets.length} street signs`);let vr=B(`#world-overlay`),yr=B(`#hud-crumb`),br=B(`#zone-bar`),xr=B(`#zb-title`),Sr=B(`#depth-focus-rail`),Cr=B(`#prox-cta`),wr=B(`#alt-rail`),Tr=B(`#city-nav-dock`),Dr=B(`#btn-city-stroll`),Or=B(`#hud-whisper`),kr=B(`#dock-scale`),Ar=B(`#dock-fps`),jr=null,Mr=document.createElement(`div`);Mr.className=`star-reticle is-hidden`,vr.appendChild(Mr);let Nr=new Map,Pr=new Map,Fr=new Map,Ir=new Map,Lr=[],Rr=[];function zr(){jr&&=(jr.remove(),null),Mr.classList.add(`is-hidden`)}function Br(){for(let e of Lr)e.remove();Lr=[]}function Hr(){for(let e of Rr)e.el.remove();Rr=[]}function Ur(){for(let e of Ir.values())e.remove();Ir.clear()}function Wr(e){if(e._size)return e._size;let t=e.style.display;e.style.display=``;let n=e.offsetWidth,r=e.offsetHeight;e.style.display=t;let i={hw:n*.5+2,hh:r*.5+1};return n>0&&(e._size=i),n>0?i:{hw:60,hh:20}}document.fonts?.addEventListener?.(`loadingdone`,()=>{for(let e of vr.children)e._size=null},{signal:a});let Gr=!0,Kr=0,qr={top:74,boxes:[],foot:0};function Jr(e,t){let n=performance.now();if(!Gr&&n-Kr<900&&qr.W===e&&qr.H===t)return qr;Gr=!1,Kr=n;let r=c.getBoundingClientRect(),i=e<=820?108:64,a=[],o=e=>{if(!e||e.classList.contains(`is-hidden`))return null;let t=e.getBoundingClientRect();return t.width>2&&t.height>2?{left:t.left-r.left,top:t.top-r.top,w:t.width,h:t.height}:null},s=o(br);if(e<=820)for(let e of[o(yr),o(c.querySelector(`.hud-right`)),s])e&&(i=Math.max(i,e.top+e.h+6));else s&&a.push({x:s.left+s.w*.5,y:s.top+s.h*.5,hw:s.w*.5+4,hh:s.h*.5+4});for(let e of[Tn,Cr,wr,Sr,Tr,Or.classList.contains(`is-fade`)?null:Or]){let t=o(e);t&&a.push({x:t.left+t.w*.5,y:t.top+t.h*.5,hw:t.w*.5+4,hh:t.h*.5+4})}return qr={top:i,boxes:a,bar:s,W:e,H:t,foot:L.foot||0},qr}rt=e=>{Dr&&(Dr.classList.toggle(`is-active`,e),Dr.textContent=Yr(e),Dr.setAttribute(`aria-pressed`,String(!!e)))};let Yr=e=>e?d(`⏸ Walking`,`⏸ 歩いています`):d(`▶ Stroll`,`▶ 散歩`);Dr?.addEventListener(`click`,e=>{e.stopPropagation(),M.setStroll(!M.state.strolling)},{signal:a}),Tr?.addEventListener(`click`,e=>{let t=e.target.closest(`[data-spot]`);t&&(e.stopPropagation(),li(t.dataset.spot))},{signal:a});function Xr(){J.activeZone<0||J.zoneOrder!==`common`||!J.zonePlanes.length||N.isOpen()?Sr.classList.add(`is-hidden`):(Sr.innerHTML=[`<div class="df-hdr">${d(`Focus`,`ピント`)}</div>`,...J.zonePlanes.map((e,t)=>`<button type="button" class="df-btn${t===J.activePlaneIdx?` is-active`:``}" data-plane="${t}">${f()?e.label.replace(/[A-Z][a-z]+/g,e=>zh[e]||``):e.label}<span class="df-cnt">${e.count}</span></button>`)].join(``),Sr.classList.remove(`is-hidden`))}let Zr=new W;function Qr(e,t){return Zr.set(e.center.x,e.center.y,e.center.z+t.z),Zr.applyMatrix4(K.matrixWorldInverse),Math.max(24,-Zr.z)}function ei(e){let t=Fe[J.activeZone],n=J.zonePlanes[e];if(!t||!n)return;J.activePlaneIdx=e,Xr(),P.playChime(e+3,!0);let r=new W(t.center.x,t.center.y,t.center.z+n.z*.55),i=96+e*10;M.flyTo(r,i,{yaw:.04,pitch:.02,durationMs:520}),J.targetFocalDist=Qr(t,n)}Sr.addEventListener(`click`,e=>{let t=e.target.closest(`[data-plane]`);t&&ei(Number(t.dataset.plane))},{signal:a});let ti=(e,t)=>(e===`common`?74:e===`fractal`?t.n>55?140:t.n>20?118:98:t.n>75?132:t.n>38?110:86)*(ce().w<=820?1.18:1),ni=e=>`
            <span class="sat-w-top">
              <span class="sat-w-ja">${Th(e.text)}</span>
              ${e.reading&&e.reading!==e.text?`<span class="sat-w-rd">${Th(e.reading)}</span>`:``}
            </span>
            ${f()?``:`<span class="sat-w-en">${Th(e.meaning)}</span>`}
          `;function ri(e,t,n=-1){let r=Fe[e],i=Be[e]||[];if(!r||!i.length)return;let a=r.center,o=[];if(J.zoneLabels=[],J.zonePlanes=[],J.fractalSatellites=[],J.activePlaneIdx=0,Hr(),t===`fractal`||t===`constellation`){let e=Ip(r,i,ue,n,{eyeDist:ti(t,r),glyph:z.kanjiScale});o.push(...e.guideVerts),J.fractalSatellites=e.wordSatellites,Mn.color.set(`#e2be70`);for(let t of e.wordSatellites){let e=document.createElement(`button`);e.type=`button`,e.className=`sat-word-chip${t.isCore?` is-core`:``}`,e.innerHTML=ni(t),e.addEventListener(`click`,e=>{e.stopPropagation(),N.open(`w`,t.wi)}),e.style.display=`none`,vr.appendChild(e),Rr.push({el:e,sat:t})}}else if(t===`common`){let e=[...i].sort((e,t)=>+(t.ch===r.key||t.ch===r.carryForm)-(e.ch===r.key||e.ch===r.carryForm)||t.words.length-e.words.length||t.masteryStage-e.masteryStage||e.strokes-t.strokes),t=[],n=e.length;n<=12?t.push({list:e,z:26,cols:4,sx:20.5,sy:17.5,yOff:-1,label:`I · Core`}):n<=32?(t.push({list:e.slice(0,8),z:28,cols:4,sx:20.5,sy:17.8,yOff:-.5,label:`I · Core`}),t.push({list:e.slice(8),z:-24,cols:5,sx:19.5,sy:16.5,yOff:-4.2,label:`II · Common`})):n<=72?(t.push({list:e.slice(0,8),z:30,cols:4,sx:20.5,sy:17.8,yOff:-.5,label:`I · Core`}),t.push({list:e.slice(8,26),z:-22,cols:6,sx:18.8,sy:16.2,yOff:-4.2,label:`II · Common`}),t.push({list:e.slice(26),z:-70,cols:8,sx:17.6,sy:15,yOff:-1,label:`III · Extended`})):(t.push({list:e.slice(0,8),z:32,cols:4,sx:20.5,sy:17.8,yOff:-.5,label:`I · Core`}),t.push({list:e.slice(8,28),z:-20,cols:6,sx:18.8,sy:16.2,yOff:-4.2,label:`II · Common`}),t.push({list:e.slice(28,64),z:-66,cols:8,sx:17.6,sy:15,yOff:-1,label:`III · Extended`}),t.push({list:e.slice(64),z:-114,cols:10,sx:16.5,sy:14.2,yOff:-1,label:`IV · Rare`})),t.forEach((e,t)=>{if(!e.list.length)return;J.zonePlanes.push({label:e.label,z:e.z,count:e.list.length});let n=Math.ceil(e.list.length/e.cols),r=Math.min(e.cols,e.list.length)*e.sx*.56,i=a.y-(n-1)*.5*e.sy+e.yOff-8.5;o.push(a.x-r,i,a.z+e.z,a.x+r,i,a.z+e.z),e.list.forEach((r,i)=>{let o=Math.floor(i/e.cols),s=i%e.cols,c=(Math.min(e.cols,e.list.length-o*e.cols)-1)*e.sx*.5,l=t%2==1?e.sx*.48:0,u=a.x-c+s*e.sx+l,d=a.y+((n-1)*.5-o)*e.sy+e.yOff,f=Math.abs(u-a.x)*.08;r.posZone.set(u,d,a.z+e.z+f),r.targetPos=r.posZone})}),Mn.color.copy(r.realmColor)}else if(t===`strokes`){let e=[...i].sort((e,t)=>e.strokes-t.strokes||t.words.length-e.words.length),t=e.length>70?15:e.length>36?12:9,n=Math.max(1,Math.ceil(e.length/t)),r=Ch(62/Math.max(1,n),11.5,15.5),o=e.length>70?11.2:13;for(let i=0;i<n;i++){let s=e.slice(i*t,(i+1)*t);if(!s.length)continue;let c=a.y-3.5+((n-1)*.5-i)*r,l=a.z+24-i*10.5,u=(s.length-1)*o*.5,d=s[0].strokes,f=s[s.length-1].strokes;J.zoneLabels.push({pos:new W(a.x-u-14,c,l),text:d===f?`${d}画`:`${d}–${f}画`,cls:`zone-tier-label is-stroke`}),s.forEach((e,t)=>{e.posZone.set(a.x-u+t*o,c,l),e.targetPos=e.posZone})}}else if(t===`sound`){let e=new Map;for(let t of i){let n=Ih(t.on[0]||t.kun[0]||``),r=e.get(n);r||(r=[],e.set(n,r)),r.push(t)}let t=i.length>75?8:7,n=11.8,r=11.5,s=11.2,c=Lh.filter(t=>e.has(t)).map(r=>{let i=e.get(r).sort((e,t)=>t.words.length-e.words.length),a=Math.max(1,Math.ceil(i.length/t));return{key:r,list:i,subCols:a,width:(a-1)*n+9.5}}),l=c.reduce((e,t)=>e+t.width,0)+Math.max(0,c.length-1)*r,u=a.x-l*.5;c.forEach(e=>{let i=u+e.width*.5,c=l>0?(i-a.x)/(l*.5):0,d=a.z+24-Math.abs(c)*24,f=Math.min(e.list.length,t),p=a.y+(t-1)*.5*s-3,m=p-(f-1)*s;o.push(i,p+6.5,d-1.5,i,m-5.5,d-1.5),J.zoneLabels.push({pos:new W(i,p+10.2,d),text:`${e.key}行`,cls:`zone-tier-label is-sound`});let h=i-(e.subCols-1)*n*.5;e.list.forEach((e,r)=>{e.posZone.set(h+Math.floor(r/t)*n,p-r%t*s,d),e.targetPos=e.posZone}),u+=e.width+r}),Mn.color.set(`#6ca8a0`)}jn.setAttribute(`position`,new Sn(o.length?o:[0,0,0,0,0,0],3)),jn.computeBoundingSphere(),Br();for(let e of J.zoneLabels){let t=document.createElement(`div`);t.className=e.cls,t.textContent=e.text,vr.appendChild(t),Lr.push(t)}Xr(),J.morphing=!0}function ii(e,t=`fractal`,n=-1){let r=Fe[e];if(!r)return;if(ui(),j?.supersede(),(k?.active||k?.inside)&&k.forget(),N.close(),En(8e3),zr(),gn(null),J.activeZone<0&&(J.preZoneCam={pivot:M.state.pivot.clone(),dist:M.state.dist,yaw:M.state.yaw,pitch:M.state.pitch}),J.activeZone>=0&&J.activeZone!==e)for(let e of Be[J.activeZone]||[])e.targetPos=e.posGalaxy;z.order=`galaxy`,c.querySelectorAll(`#order-seg .seg-btn`).forEach(e=>{e.classList.toggle(`is-active`,e.dataset.order===`galaxy`)}),J.activeZone=e,J.zoneOrder=t,J.zoneFocusKi=n,J.hoveredConstIdx=-1,ri(e,t,n),P.playChime(e,!1),oi(r,J.fractalSatellites.length),c.querySelectorAll(`#zb-order-seg .zb-btn`).forEach(e=>{e.classList.toggle(`is-active`,e.dataset.zorder===t)}),br.classList.remove(`is-hidden`),Cr.classList.add(`is-hidden`),Or.classList.add(`is-fade`);let i=J.zonePlanes[0]?.z??28,a=t===`common`?new W(r.center.x,r.center.y,r.center.z+i*.6):new W(r.center.x,r.center.y+1,r.center.z+6),o=ti(t,r);M.flyTo(a,o,{yaw:.04,pitch:.02,durationMs:780,lockMs:680}),J.targetFocalDist=t===`common`?62:o,Ci()}function oi(e,t){xr.innerHTML=`<span class="zb-seal">${Th(e.displaySign)}</span>${f()?``:`<strong>${Th(e.gloss)}</strong>`}<span>${Th(e.nameJa||``)} · ${d(`${e.n} kanji`,`漢字${e.n}字`)}${t?` · ${d(`${t} words`,`言葉${t}`)}`:``}</span>`}function si(e){if(J.activeZone<0)return;let t=Fe[J.activeZone];if(J.zoneOrder=e,ri(J.activeZone,e,J.zoneFocusKi),c.querySelectorAll(`#zb-order-seg .zb-btn`).forEach(t=>{t.classList.toggle(`is-active`,t.dataset.zorder===e)}),t){let n=J.zonePlanes[0]?.z??28,r=e===`common`?new W(t.center.x,t.center.y,t.center.z+n*.6):new W(t.center.x,t.center.y+1,t.center.z+6),i=ti(e,t),a=e===`sound`?Math.max(i*1.24,148):i;M.flyTo(r,a,{yaw:e===`common`?.03:.04,pitch:.02,durationMs:680,lockMs:420}),J.targetFocalDist=e===`common`?62:a}}function ci(e=!0){if(J.activeZone>=0){for(let e of Be[J.activeZone]||[])e.targetPos=z.order===`sound`?e.posSound:z.order===`depth`?e.posDepth:e.posGalaxy;J.morphing=!0}if(J.activeZone=-1,J.zoneFocusKi=-1,J.zoneLabels=[],J.zonePlanes=[],J.fractalSatellites=[],Br(),Hr(),br.classList.add(`is-hidden`),Sr.classList.add(`is-hidden`),e){if(J.preZoneCam){let e=J.preZoneCam;J.preZoneCam=null,M.flyTo(e.pivot,e.dist,{yaw:e.yaw,pitch:e.pitch,durationMs:920})}else li(`sky`)}Ci()}Ze=()=>{if(J.activeZone<0)return null;let e=Fe[J.activeZone];return e?{center:e.center,minDist:28,maxDist:J.zoneOrder===`sound`?210:185,maxPan:108}:null},Qe=()=>{J.activeZone>=0&&ci(!0)};function li(e){ui(),j?.supersede(),(k?.active||k?.inside)&&k.forget(),N.close(),En(1e4),J.activeZone>=0&&ci(!1),zr();let t=e===`street`?Oh:e===`lane`?kh:e===`crossing`?Ah:e===`shrine`?jh:e===`rooftops`?Mh:Ph;M.flyTo(t.pivot,t.dist,{yaw:t.yaw,pitch:t.pitch,durationMs:1040})}function ui(){A&&(A=null,M.cancelFlight(),En(12e3),k?.forget(),Ci())}function di(e=null){let n=A;if(!n||g||t.paused?.())return!1;let r=++n.leg;return En(12e3),M.flyTo(n.eye.pivot,n.eye.dist,{yaw:n.eye.yaw,pitch:n.eye.pitch,durationMs:620,onArrive(){g||A!==n||r!==n.leg||t.paused?.()||(A=null,n.resume(e)||(k?.forget(),Ci()))}}),!0}function X(e,n=0){if(g||t.paused?.()||A)return!1;let r=of(e,n,{wordRows:ue,sentByWord:Se,sentences:be,starRecords:G,kanjiByChar:ve,hideWordSet:Ae});if(!r)return!1;let i=r.stars.map(e=>G[e]?.pos);if(i.some(e=>!e?.isVector3))return!1;let a=i.reduce((e,t)=>e.add(t),new W).divideScalar(i.length),o=H.degToRad(K.fov/2),s=Math.atan(Math.tan(o)*Math.min(.6,.8*K.aspect)),c=Math.max(...i.map(e=>e.distanceTo(a))),l=Math.min(1050,Math.max(168,c/Math.sin(s)));if(k?.inside&&J.activeZone<0){let{pivot:t,dist:n,yaw:i,pitch:a}=M.state,o={pivot:t.clone(),dist:n,yaw:i,pitch:a},s=N.parkWord(e);if(!s)return!1;let c=document.createElement(`button`);c.type=`button`,c.className=`crumb-btn is-root is-current`,c.dataset.crumb=`return-word`,c.textContent=`↶ `+r.text,A={route:r,resume:s,eye:o,back:c,leg:0},Ci(),c.focus({preventScroll:!0})}else N.close(),j?.supersede(),J.activeZone>=0&&ci(!1);let u=A&&k.source;u?.kind===`w`&&u.id===e&&u.text===r.text&&u.reading===ue[e][1]&&gn(u,4200);let d=A,f=d?.leg;return P.playChime(e,!0),M.flyTo(a,l,{yaw:.24,pitch:.12,durationMs:1120,onArrive(){g||t.paused?.()||document.hidden||A!==d||f!==d?.leg||r.sentence&&!N.isOpen()&&Dn(r.sentence)}}),!0}wr.addEventListener(`click`,e=>{let t=e.target.closest(`[data-alt]`);t&&li(t.dataset.alt)},{signal:a}),B(`#zb-order-seg`).addEventListener(`click`,e=>{let t=e.target.closest(`[data-zorder]`);t&&si(t.dataset.zorder)},{signal:a}),B(`#zb-part-btn`).addEventListener(`click`,()=>{let e=Fe[J.activeZone];if(!e)return;let t=Te.get(e.key);t!=null&&N.open(`p`,t)},{signal:a}),B(`#zb-exit-btn`).addEventListener(`click`,()=>ci(!0),{signal:a}),Cr.addEventListener(`click`,()=>{J.proxConstIdx>=0&&ii(J.proxConstIdx,`fractal`)},{signal:a});let fi=e=>e===`street`?d(`路 Kyoto street`,`路 京都の通り`):e===`crossing`?d(`交 Crossing`,`交 交差点`):e===`rooftops`?d(`階 Rooftops`,`階 屋根の上`):d(`宙 Night sky`,`宙 夜空`),pi=e=>`${e.displaySign} ${f()?e.nameJa||``:e.gloss}`.trim();function mi(){let e=k?.source;return e?.text?d(`Street · `+e.text,`路 `+e.text):J.activeZone>=0?pi(Fe[J.activeZone]):fi(J.altitudeTier)}N=vf({stageEl:B(`#fractal-stage`),nodesEl:B(`#fractal-nodes`),svgEl:B(`#fractal-svg`),trailEl:B(`#fractal-trail`),getHostSize:ce,data:{starRecords:G,wordRows:ue,wordsOf:oe,parts:de,soundSeries:fe,soundByKanji:pe,readIn:r.readIn,staleReadings:r.staleReadings,partToKanji:we,radMasks:me,radGrid:he,semByWord:ye,sentByWord:Se,sentences:be,articles:xe,grammarList:Ce,wordByText:_e,kanjiByChar:ve,nearData:Oe,ijiDokunData:ke,hideWordSet:Ae},callbacks:{say:d,isMounted:!n,getOriginLabel:mi,isKanjiKnown:e=>je.has(e),canOpen:e=>!!t.canOpen?.(e),onOpenNative:e=>aa(e),onPhoneticPing:e=>P.playChime(e,!0),onFollowToSky:(e,t)=>X(e,t),onToggleKnownChars(e){if(!n)return!1;let t=e.every(e=>je.has(e));for(let n of e)t?je.delete(n):je.add(n);return gr(!0),P.playChime(t?1:6,!t),!t},onSpeak:(e,t)=>_.listen(e,e.currentTarget,t),onFlyToKanjiStar(e){let t=G[e];t&&(ci(!1),J.hoveredKi=e,M.flyTo(t.pos,32,{yaw:.14,pitch:.04,durationMs:1020}))},onFlyToKanji(e){let t=G[e];t&&ii(t.constIdx,J.zoneOrder||`fractal`,e)},onStateChange(e){if(_.retire(),e&&A&&ui(),zr(),e&&En(12e3),wr.classList.toggle(`is-dim`,!!e),br.classList.toggle(`is-hidden`,!!e||J.activeZone<0),Sr.classList.toggle(`is-hidden`,!!e||J.activeZone<0||J.zoneOrder!==`common`),Cr.classList.add(`is-hidden`),Or.classList.toggle(`is-fade`,!!e||J.hasInteracted||J.activeZone>=0),e&&P.playChime(e.id,e.kind===`w`),e?.kind===`k`)J.focusedKi=e.id;else if(e?.kind===`w`){let t=ue[e.id]?.[4]?.[0];J.focusedKi=t??-1}else J.focusedKi=-1;Ci()},onBeforeClose(e,t){k?.inside&&k.prepareHome(e,t)},onClose(){J.focusedKi=-1,wr.classList.remove(`is-dim`),br.classList.toggle(`is-hidden`,J.activeZone<0),Xr(),Ci(),k?.inside&&k.home(),j?.close()}}});function hi(e){z.lens=e,c.querySelectorAll(`#lens-seg .seg-btn`).forEach(t=>{t.classList.toggle(`is-active`,t.dataset.lens===e)})}B(`#lens-seg`)?.addEventListener(`click`,e=>{let t=e.target.closest(`[data-lens]`);t&&hi(t.dataset.lens)},{signal:a});let gi=B(`#btn-readings`);function _i(e){J.showStreetReadings=typeof e==`boolean`?e:!J.showStreetReadings,gi?.classList.toggle(`is-active`,J.showStreetReadings),J.showStreetReadings||Ur()}gi?.addEventListener(`click`,()=>_i(),{signal:a});let vi=B(`#btn-audio`);vi?.addEventListener(`click`,()=>{let e=P.toggle();vi.classList.toggle(`is-active`,e),vi.textContent=yi(),vi.setAttribute(`aria-pressed`,String(!!e))},{signal:a});let yi=()=>vi.classList.contains(`is-active`)?d(`♪ Sound on`,`♪ 音あり`):d(`♪ Sound`,`♪ 音`),bi=new W;function xi(){let e=null,t=-1/0;for(let n of Fe){let r=K.position.distanceTo(n.center);if(r<12||r>980||(bi.copy(n.center).project(K),bi.z<-1||bi.z>1)||Math.abs(bi.x)>.92||Math.abs(bi.y)>.88)continue;let i=Math.max(.05,1-Math.hypot(bi.x,bi.y)*.85)*(1+(n.isMajor?.55:0)+Math.sqrt(n.n)*.08)/Math.max(45,r);i>t&&(t=i,e=n)}return e}function Ci(e=void 0){if(A){let{back:e,route:t}=A;e.setAttribute(`aria-label`,d(`Back to `+t.text,t.text+`に戻る`)),yr.firstChild!==e&&yr.replaceChildren(e),c.dataset.at=``,Gr=!0;return}let t=J.altitudeTier,n=fi(t),r=!N.isOpen()&&J.activeZone<0,i=[`<button type="button" class="crumb-btn is-root${r?` is-current`:``}" data-crumb="root">${n}</button>`];if(t===`sky`&&r){let t=e===void 0?xi():e;t&&M.state.dist<520&&i.push(`<span class="crumb-sep">›</span><button type="button" class="crumb-btn" data-crumb="family" data-id="${t.i}">${Th(pi(t))}</button>`)}else if(J.activeZone>=0){let e=Fe[J.activeZone];i.push(`<span class="crumb-sep">›</span><button type="button" class="crumb-btn${N.isOpen()?``:` is-current`}" data-crumb="family" data-id="${e.i}">${Th(pi(e))}</button>`)}let a=N.getCurrent();if(a){let e=a.kind===`w`?ue[a.id]?.[0]:a.kind===`k`?`${G[a.id]?.ch} ${f()?``:G[a.id]?.meaning}`:a.kind===`p`?`${de[a.id]?.[0]} ${f()?p(de[a.id]?.[1]):de[a.id]?.[2]||``}`:Ce[a.id]?.p;i.push(`<span class="crumb-sep">›</span><span class="crumb-btn is-current">${Th(e)}</span>`)}yr.innerHTML=i.join(``),c.dataset.at=a?`world`:J.activeZone>=0?`family`:``,Gr=!0}m=()=>{Ci(),vi&&(vi.textContent=yi()),Dr&&(Dr.textContent=Yr(M.state.strolling)),J.proxConstIdx=-1;for(let e of[Pr,Nr]){for(let t of e.values())t.remove();e.clear()}Ur();for(let e of Rr)e.el.innerHTML=ni(e.sat),e.el._size=null;J.activeZone>=0&&oi(Fe[J.activeZone],J.fractalSatellites.length),Xr(),wn.active&&En(6e3),N.refresh()},yr.addEventListener(`click`,e=>{let t=e.target.closest(`[data-crumb]`);t&&(t.dataset.crumb===`return-word`?t===A?.back&&(e.preventDefault(),e.stopPropagation(),di()):(N.close(),t.dataset.crumb===`root`?li(J.altitudeTier===`street`?`sky`:`street`):t.dataset.crumb===`family`&&ii(Number(t.dataset.id),J.zoneOrder)))},{signal:a});function wi(e){ui(),z.order=e,N.close(),En(1e4),ci(!1);for(let t of G)t.targetPos=e===`sound`?t.posSound:e===`depth`?t.posDepth:t.posGalaxy;J.morphing=!0,c.querySelectorAll(`#order-seg .seg-btn`).forEach(t=>{t.classList.toggle(`is-active`,t.dataset.order===e)}),e===`depth`?M.flyTo(new W(Nh.x,Nh.y,Nh.z-25),145,{yaw:0,pitch:.04,durationMs:950}):e===`sound`?M.flyTo(Nh,230,{yaw:.18,pitch:.16,durationMs:950}):li(`sky`)}B(`#order-seg`)?.addEventListener(`click`,e=>{let t=e.target.closest(`[data-order]`);t&&wi(t.dataset.order)},{signal:a}),B(`#btn-grammar`)?.addEventListener(`click`,()=>{N.getCurrent()?.kind===`g`?N.close():N.open(`g`,0)},{signal:a});let Ti=B(`#search-input`),Ei=B(`#search-drop`),Oi=[];function ji(e){let t=e.trim().toLowerCase();if(!t){Ei.classList.add(`is-hidden`),Oi=[];return}let n=[];for(let e of Fe)if((e.key===t||e.carryForm===t||e.displaySign.includes(t)||e.gloss.toLowerCase().includes(t)||e.nameJa&&e.nameJa.includes(t))&&n.push({kind:`zone`,score:e.key===t||e.carryForm===t||e.gloss.toLowerCase()===t?.1:1.2,id:e.i,title:e.displaySign,rd:e.nameJa||``,mean:`${e.gloss} (${e.n} kanji)`,badge:`Depth Corridor`}),n.length>=8)break;for(let e=0;e<ue.length;e++){let[r,i,a,o]=ue[e];if((r===t||r.includes(t)||i.includes(t)||String(a).toLowerCase().includes(t))&&n.push({kind:`w`,score:r===t?0:String(a).toLowerCase().startsWith(t)?1.5:3.5,id:e,title:r,rd:i,mean:String(a).split(`,`)[0],badge:o?`Word · N${o}`:`Word`}),n.length>=26)break}for(let e of G)if((e.ch===t||e.meaning.toLowerCase().includes(t)||e.on.some(e=>e.toLowerCase().includes(t))||e.kun.some(e=>e.replace(/\./g,``).toLowerCase().includes(t)))&&n.push({kind:`k`,score:e.ch===t?.2:e.meaning.toLowerCase().startsWith(t)?1.8:3.8,id:e.ki,title:e.ch,rd:e.on[0]||e.kun[0]?.replace(/\./g,``)||``,mean:e.meaning,badge:`Kanji`}),n.length>=42)break;for(let e of Ce)if((e.p.includes(t)||e.mEn.toLowerCase().includes(t)||e.mJa.includes(t))&&n.push({kind:`g`,score:e.p.includes(t)?.5:2.2,id:e.idx,title:e.p,rd:e.lv,mean:e.mEn,badge:`Particle`}),n.length>=52)break;for(let e=0;e<de.length;e++){let r=de[e];if((r[0]===t||r[2]&&r[2].toLowerCase().includes(t)||r[1]&&r[1].includes(t))&&n.push({kind:`p`,score:r[0]===t?.4:2.8,id:e,title:r[0],rd:r[1]||``,mean:r[2]||`radical`,badge:`Radical · ${(we[e]||[]).length}`}),n.length>=60)break}n.sort((e,t)=>e.score-t.score),Oi=n.slice(0,14);let r={w:` is-word`,k:``,p:` is-part`,zone:` is-part`,g:` is-gram`};Ei.innerHTML=Oi.length?Oi.map((e,t)=>`
            <button type="button" class="search-row" data-hit="${t}">
              <div class="search-row-l">
                <span class="search-glyph${r[e.kind]||``}">${Th(e.title)}</span>
                <span class="search-rd">${Th(e.rd)}</span>
                <span class="search-mean">${Th(e.mean)}</span>
              </div>
              <span class="search-badge">${Th(e.badge)}</span>
            </button>
          `).join(``):`<div style="padding:10px;font-size:12px;color:rgba(246,242,232,0.5)">No matches for “${Th(e)}”</div>`,Ei.classList.remove(`is-hidden`)}function Mi(e){e&&(Ei.classList.add(`is-hidden`),Ti.blur(),e.kind===`zone`?ii(e.id,`fractal`):N.open(e.kind,e.id))}Ti?.addEventListener(`input`,()=>ji(Ti.value),{signal:a}),Ti?.addEventListener(`keydown`,e=>{e.key===`Enter`&&Oi.length?(e.preventDefault(),Mi(Oi[0])):e.key===`Escape`&&(Ei.classList.add(`is-hidden`),Ti.blur())},{signal:a}),Ei?.addEventListener(`click`,e=>{let t=e.target.closest(`[data-hit]`);t&&Mi(Oi[Number(t.dataset.hit)])},{signal:a});let Ni=B(`#tweakpane-host`),Pi=B(`#btn-tune`),Fi=()=>{};if(n&&Ni&&t.Pane){te=new t.Pane({container:Ni,title:`Atmosphere & Optics`});let e=te.addFolder({title:`Flight & Camera`});e.addBinding(z,`panSpeed`,{min:.3,max:2.5,step:.05,label:`Glide Speed`}),e.addBinding(z,`orbitSpeed`,{min:.3,max:2.2,step:.05,label:`Look Speed`}),e.addBinding(z,`zoomSpeed`,{min:.4,max:2.4,step:.05,label:`Flight Speed`}),e.addBinding(z,`ambientDrift`,{label:`Gentle Drift`}).on(`change`,e=>{M.state.ambientDrift=e.value});let n=te.addFolder({title:`Optics & Mist`});n.addBinding(z,`bloomStrength`,{min:0,max:.8,step:.02,label:`Neon & Star Bloom`}),n.addBinding(z,`nebulaIntensity`,{min:0,max:1.5,step:.05,label:`Night Mist`}),n.addBinding(z,`kanjiScale`,{min:1.2,max:3.6,step:.05,label:`Kanji Scale`}),n.addBinding(z,`threadOpacity`,{min:0,max:.65,step:.02,label:`Starlight Threads`}),n.addBinding(z,`goldGlow`,{min:.6,max:2,step:.05,label:`Warmth`}),Fi=e=>{let t=typeof e==`boolean`?e:Ni.classList.contains(`is-hidden`);Ni.classList.toggle(`is-hidden`,!t),Pi?.classList.toggle(`is-active`,t)},Pi?.addEventListener(`click`,()=>Fi(),{signal:a}),new URLSearchParams(location.search).has(`tune`)&&Fi(!0)}else Pi&&(Pi.style.display=`none`);let Z=new W,Ii=new W,Li=new ro,Ri=new U,zi=[...D.signMeshes,...D.occluderMeshes],Bi=0,Vi=Om({camera:K,targets:zi,signs:D.signTargets,stars:G,kanjiByChar:ve,rect:se});k=_h({canvas:He,stage:c,camera:K,scene:Ge,neighbors:[tr,hr,Gn],control:M,button:B(`#btn-sign-lift`),rect:se,pick:Vi.pick,choose:Vi.choose,reduced:wh,say:d,ready:()=>!g&&L.ready&&!t.paused?.()&&!N.isOpen()&&J.activeZone<0&&K.position.y<28&&z.order===`galaxy`,open(e){if(g||t.paused?.()||!G[e])return!1;zr(),En(12e3),N.open(`k`,e);let n=N.getCurrent();return!!(n&&n.kind===`k`&&n.id===e)}}),j=bh({ready:()=>L.ready&&!g&&!!R.ok,wordRows:ue,starRecords:G,kanjiByChar:ve,hideWordSet:Ae,open(e,t){if(g)return!1;ui(),M.holdHere(),k?.forget(),zr(),En(12e3),N.open(e,t);let n=N.getCurrent();return!!(n&&n.kind===e&&n.id===t)}});function Hi(e,t,n=!1){let r=se(),i=r.width,a=r.height,o=e-r.left,s=t-r.top,c=J.activeZone>=0;if(!c&&K.position.y<145){Ri.set(o/i*2-1,-(s/a)*2+1),Li.setFromCamera(Ri,K);let e=Li.intersectObjects(zi,!1);if(e.length>0){let t=e[0],n=t.object.userData?.signTarget;if(n&&t.distance<210)return Z.copy(n.pos).project(K),{kind:n.kind,id:n.id,sign:n,sx:(Z.x*.5+.5)*i,sy:(-Z.y*.5+.5)*a,camD:t.distance};if(!n&&t.distance<95)return null}if(K.position.y<24&&D.streetMesh){let e=Li.intersectObject(D.streetMesh,!1);if(e.length>0){let t=e[0],n=t.point,r=Math.abs(n.x)<3.4&&n.z<26&&n.z>-106,i=Math.abs(n.x)<28&&n.z<=-40&&n.z>=-68;if(t.distance>4&&t.distance<72&&(r||i))return{kind:`street`,point:n.clone(),sx:o,sy:s,camD:t.distance}}}}let l=null,u=1/0,d=a*.5/Math.tan(H.degToRad(K.fov*.5)),f=c?Be[J.activeZone]||[]:G;if(c||K.position.y>55||M.state.dist<320)for(let e of f){let t=K.position.distanceTo(e.pos);if(t<6||t>460||c&&J.zoneOrder===`common`&&J.focalDist-t>15||(Z.copy(e.pos).project(K),Z.z<-1||Z.z>1))continue;let n=(Z.x*.5+.5)*i,r=(-Z.y*.5+.5)*a;if(c&&(r<qr.top||i<=820&&r>a-qr.foot-40))continue;let f=Ch(e.baseScale*z.kanjiScale/t*d*.68,18,56),p=(n-o)**2+(r-s)**2;if(p<=f*f){let i=c?Math.abs(t-J.focalDist)/90:t/460,a=p/(f*f)*.42+i;a<u&&(u=a,l={kind:`k`,id:e.ki,sx:n,sy:r,camD:t})}}if(!l&&!n&&(!c||J.zoneOrder!==`fractal`&&J.zoneOrder!==`constellation`)){let e=1156;for(let t=0;t<nr.count;t++){let n=Ve[t];if(n.kind===2||cr[t]<.3||c&&n.constIdx!==J.activeZone)continue;let r=n.constIdx===-2&&n.basePos?tu(n.basePos,Bi,Ii):n.pos,u=K.position.distanceTo(r),d=n.kind===3?620:z.wordRange*1.25;if(u<5||u>d||c&&J.zoneOrder===`common`&&J.focalDist-u>14)continue;Z.copy(r).applyMatrix4(K.matrixWorldInverse);let f=-Z.z,p=n.scaleH*nr.aspect*.5*(n.constIdx===-2?Math.min(1,f*.048/n.scaleH):1);if(!c&&f>0&&K.projectionMatrix.elements[0]*(Z.x-p)/f<-.98||(Z.applyMatrix4(K.projectionMatrix),Z.z<-1||Z.z>1))continue;let m=(Z.x*.5+.5)*i,h=(-Z.y*.5+.5)*a,g=(m-o)**2+(h-s)**2;g<e&&(e=g,l=n.kind===3?{kind:`g`,id:n.gi,fw:n,sx:m,sy:h,camD:u}:{kind:`w`,id:n.wi,fw:n,sx:m,sy:h,camD:u})}}if(!l&&!c&&K.position.y>48&&z.order===`galaxy`){let e=-1,t=-1,n=88,r=o,c=s,u=800;for(let l=0;l<G.length;l++){let d=G[l],f=K.position.distanceTo(d.pos);if(f<14||f>1850||(Z.copy(d.pos).project(K),Z.z<-1||Z.z>1))continue;let p=(Z.x*.5+.5)*i,m=(-Z.y*.5+.5)*a;if(p<-24||p>i+24||m<-24||m>a+24)continue;let h=Math.hypot(p-o,m-s);if(h>88)continue;let g=h*(Fe[d.constIdx]?.isMajor?.86:1)+f*.008;g<n&&(n=g,e=d.constIdx,t=d.ki,r=p,c=m,u=f)}for(let l=0;l<Fe.length;l++){let d=Fe[l],f=K.position.distanceTo(d.center);if(f<20||f>1850||(Z.copy(d.center).project(K),Z.z<-1||Z.z>1))continue;let p=(Z.x*.5+.5)*i,m=(-Z.y*.5+.5)*a,h=Math.hypot(p-o,m-s);if(h>92.4)continue;let g=h*(d.isMajor?.8:.96);g<n&&(n=g,e=d.i,t=-1,r=p,c=m,u=f)}e>=0&&(l={kind:`const`,id:e,nearKi:t,sx:r,sy:c,camD:u})}return l}let Ui=null;c.addEventListener(`pointermove`,e=>{M.state.dragging||N.isOpen()||e.target?.closest?.(`.hud-top, .alt-rail, .zone-bar, .city-nav-dock, .depth-focus-rail, .hud-dock, .tp-host, .living-sentence-bar`)||(Ui={x:e.clientX,y:e.clientY})},{signal:a}),c.addEventListener(`pointerleave`,()=>{Ui=null,J.hoveredKi=-1,J.hoveredConstIdx=-1,He.classList.remove(`is-pointer`),zr()},{signal:a});function Wi(){if(!Ui||M.state.dragging||N.isOpen())return;let{x:e,y:t}=Ui;Ui=null;let n=Hi(e,t),r=J.activeZone>=0;if(J.hoveredKi=n?.kind===`k`?n.id:n?.kind===`const`&&n.nearKi>=0?n.nearKi:-1,J.hoveredConstIdx=n?.kind===`const`?n.id:n?.kind===`k`&&!r?G[n.id].constIdx:-1,He.classList.toggle(`is-pointer`,!!n),n?.sign?gn(n.sign,0):gn(null),n&&(n.kind===`const`||n.kind===`k`)?(Mr.style.left=`${n.sx.toFixed(1)}px`,Mr.style.top=`${n.sy.toFixed(1)}px`,Mr.classList.remove(`is-hidden`)):Mr.classList.add(`is-hidden`),n&&n.kind!==`street`){if(jr||(jr=document.createElement(`div`),jr.className=`star-tip`,vr.appendChild(jr)),n.sign){let e=n.sign;jr.innerHTML=`
            <div class="star-tip-top">
              <span class="star-tip-ch" style="color:var(--gold-bright)">${Th(e.text)}</span>
              <span class="star-tip-m">${Th(e.reading)}</span>
            </div>
            ${f()?``:`<div class="star-tip-sub">${Th(e.meaning)}</div>`}
          `}else if(n.kind===`const`){let e=Fe[n.id],t=n.nearKi>=0?G[n.nearKi]:null,r=(Be[n.id]||[]).slice(0,4).map(e=>e.ch).join(`・`),i=t?`${t.ch}`:e.displaySign,a=f()?t?pi(e):e.nameJa||``:t?`${t.meaning} · ${e.displaySign} ${e.gloss}`:`${e.gloss}${e.nameJa?` (${e.nameJa})`:``}`;jr.innerHTML=`
            <div class="star-tip-top">
              <span class="star-tip-ch" style="color:var(--gold-bright)">${Th(i)}</span>
              <span class="star-tip-m">${Th(a)}</span>
            </div>
            <div class="star-tip-sub">${Th(r)} · ${d(`${e.n} kanji · click to go in`,`漢字${e.n}字 · クリックで中へ`)}</div>
          `}else if(n.kind===`k`){let e=G[n.id],t=Fe[e.constIdx],i=!r&&M.state.dist>150;jr.innerHTML=`
            <div class="star-tip-top">
              <span class="star-tip-ch">${Th(e.ch)}</span>
              <span class="star-tip-m">${Th(f()?e.kun[0]?.replace(/\./g,``)||``:e.meaning)}</span>
            </div>
            <div class="star-tip-sub">${Th(e.on[0]||e.kun[0]?.replace(/\./g,``)||``)} · ${e.strokes}画 · ${d(`${e.words.length} words`,`言葉${e.words.length}`)}${i&&t?d(` · click for ${Th(t.displaySign)}`,` · クリックで${Th(t.displaySign)}の仲間へ`):``}</div>
          `}else if(n.kind===`w`){let e=n.fw;jr.innerHTML=`
            <div class="star-tip-top">
              <span class="star-tip-ch" style="color:var(--gold-bright)">${Th(e.text)}</span>
              <span class="star-tip-m">${Th(e.reading)}</span>
            </div>
            ${f()?``:`<div class="star-tip-sub">${Th(String(e.meaning).split(`,`)[0])}</div>`}
          `}else if(n.kind===`g`){let e=n.fw;jr.innerHTML=`
            <div class="star-tip-top">
              <span class="star-tip-ch" style="color:var(--opal)">${Th(e.text)}</span>
              <span class="star-tip-m">${Th(e.reading)}</span>
            </div>
            ${f()?``:`<div class="star-tip-sub">${Th(e.meaning)}</div>`}
          `}jr.style.left=`${n.sx}px`,jr.style.top=`${n.sy}px`}else jr&&=(jr.remove(),null)}let Gi=new W,Ki=new ro,qi=new U,Ji=new Hn(new W(0,1,0),-Oh.pivot.y),Yi=new W;$e=(e,t,n)=>{if(N.isOpen()||wn.active)return null;let r=se(),i=r.width,a=r.height,o=e-r.left,s=t-r.top,c=J.activeZone>=0,l=()=>{let n=Hi(e,t);if(!n||n.kind!==`k`||n.sign)return null;let r=G[n.id];return r?{kind:`kanji`,id:n.id,zone:J.activeZone,point:r.pos.clone(),minDist:c?28:9}:null},u=()=>{let n=Hi(e,t);return!n||n.kind!==`g`&&n.kind!==`w`||n.sign?null:(qi.set(o/i*2-1,-(s/a)*2+1),Ki.setFromCamera(qi,K),{kind:n.kind===`g`?`grammar`:`word`,id:n.id,zone:J.activeZone,point:K.position.clone().addScaledVector(Ki.ray.direction,Math.max(1,n.camD||1))})};if(c){let e=n&&n.closest?n.closest(`.sat-word-chip`):null;if(e){let t=Rr.find(t=>t.el===e);if(!t||!t.sat||!t.sat.pos)return null;qi.set(o/i*2-1,-(s/a)*2+1),Ki.setFromCamera(qi,K);let n=Math.max(1,Gi.copy(t.sat.pos).sub(K.position).dot(Ki.ray.direction));return{kind:`word`,id:t.sat.wi,zone:J.activeZone,point:K.position.clone().addScaledVector(Ki.ray.direction,n)}}return l()||u()}let d=()=>({kind:`town`,id:-1,point:Oh.pivot.clone(),minDist:Oh.dist,arriveAtMin:!0,pitch:Oh.pitch,yaw:Oh.yaw});if(K.position.y<60){let n=M.state;return n.townPinchAt>0&&performance.now()-n.townPinchAt<2500&&n.tDist>Oh.dist+1&&Math.hypot(e-n.townPinchX,t-n.townPinchY)<14?d():null}if(z.order===`galaxy`){let r=n&&n.closest?n.closest(`.const-badge`):null;if(r){for(let[e,t]of Pr.entries())if(t===r){qi.set(o/i*2-1,-(s/a)*2+1),Ki.setFromCamera(qi,K);let t=Math.max(1,Gi.copy(Fe[e].center).sub(K.position).dot(Ki.ray.direction));return{kind:`family`,id:e,zone:-1,point:K.position.clone().addScaledVector(Ki.ray.direction,t),minDist:62}}}let c=Hi(e,t),l=c&&(c.kind===`g`||c.kind===`w`)&&!c.sign?c:null,u=l?Math.max(1,l.camD||1):0;l&&(c=Hi(e,t,!0));let d=(e,t=null,n=0)=>{qi.set(o/i*2-1,-(s/a)*2+1),Ki.setFromCamera(qi,K);let r=Math.max(1,Gi.copy(t?t.pos:e.center).sub(K.position).dot(Ki.ray.direction)),c=n>0?Math.min(r,n):r;return{kind:`family`,id:e.i,zone:-1,point:K.position.clone().addScaledVector(Ki.ray.direction,c),minDist:62}};if(c&&c.kind===`const`&&Fe[c.id])return d(Fe[c.id],c.nearKi>=0&&G[c.nearKi]||null,u);if(c&&c.kind===`k`&&!c.sign&&G[c.id]){let e=Fe[G[c.id].constIdx];if(e)return d(e,G[c.id],u)}let f=a*.5/Math.tan(H.degToRad(K.fov*.5)),p=null,m=1/0;for(let e of Fe){let t=K.position.distanceTo(e.center);if(t<30||t>1500||(Gi.copy(e.center).project(K),Gi.z<-1||Gi.z>1))continue;let n=(Gi.x*.5+.5)*i,r=(-Gi.y*.5+.5)*a,c=Ch(e.radius3D/t*f*1.1,30,240),l=Math.hypot(n-o,r-s);if(l>c)continue;let u=Pr.get(e.i),d=!!u&&u.style.display!==`none`,h=l/c+(d?0:.5)+t/5e3;h<m&&(m=h,p=e)}if(p)return d(p,null,u)}if(M.state.dist<240){let e=l();if(e)return e}return qi.set(o/i*2-1,-(s/a)*2+1),Ki.setFromCamera(qi,K),Ki.ray.intersectPlane(Ji,Yi)&&Math.abs(Yi.x)<150&&Yi.z>-200&&Yi.z<120?d():u()},tt=e=>{e&&!N.isOpen()&&(e.kind===`family`&&J.activeZone<0&&z.order===`galaxy`?ii(e.id,`fractal`):e.kind===`kanji`&&e.zone===J.activeZone&&(Ei?.classList.add(`is-hidden`),N.open(`k`,e.id)))};{Il(c,{signal:a});let e=0,t=0,n=``,r=null,i=0,o=0;c.addEventListener(`wheel`,a=>{if(!(a.ctrlKey||a.metaKey)||!N.isOpen()||a.target&&a.target.closest&&a.target.closest(`.search-drop, .tp-rotv, .fw-sent-box, .fw-g-ex-list`))return;a.preventDefault(),a.stopImmediatePropagation();let s=performance.now(),c=s-t;if(t=s,r){let e=Math.hypot(a.clientX-r.x,a.clientY-r.y)<14;if(c<260&&e){if(a.deltaY>=0){i=0;return}if(i+=-a.deltaY,i<4)return}r=null,i=0}let l=``;try{l=JSON.stringify(N.getCurrent?N.getCurrent():null)}catch{l=``}(l!==n||c>3e3)&&(e=0,o=0),n=l,a.deltaY<0?(o+=-a.deltaY,o>=4&&(e=0,o=0)):(o=0,e+=a.deltaY,e>40&&(e=0,r={x:a.clientX,y:a.clientY},M.spendPinch(-1,a),M.state.lastPinchAt=s,N.stepBack()))},{passive:!1,capture:!0,signal:a});let s=B(`#fractal-stage`);if(s&&typeof MutationObserver<`u`){let t=new MutationObserver(()=>{e=0,i=0,o=0,n=``,r=null,M.resetHand()});t.observe(s,{attributes:!0,attributeFilter:[`class`]}),a.addEventListener(`abort`,()=>t.disconnect())}}He.addEventListener(`click`,e=>{if(!M.wasClick()||N.isOpen())return;Ei?.classList.add(`is-hidden`);let t=Hi(e.clientX,e.clientY);if(!t)return;let n=J.activeZone>=0;if(A&&t.kind===`k`&&!t.sign&&A.route.stars.includes(t.id))di({kind:`k`,id:t.id});else if(A&&ui(),t.kind===`street`)M.walkToStreetPoint(t.point);else if(t.kind===`const`)ii(t.id,`fractal`,t.nearKi??-1);else if(t.kind===`k`&&!n&&M.state.dist>150)ii(G[t.id].constIdx,`fractal`,t.id);else{if(t.sign){J.lastClickedSign=t.sign;let e=Xi(t.sign);if(e){aa(e);return}gn(t.sign,2600)}N.open(t.kind,t.id)}},{signal:a});function Xi(e){if(n||!t.onOpen||!t.canOpen)return null;let r=e.kind===`k`?{kind:`kanji`,char:G[e.id]?.ch||e.text}:{kind:`word`,word:ue[e.id]?.[0]||e.text,reading:e.reading};return t.canOpen(r)?r:null}window.addEventListener(`keydown`,e=>{document.activeElement!==Ti&&document.activeElement?.tagName!==`TEXTAREA`&&(t.paused?.()||e.ctrlKey||e.metaKey||e.altKey||(e.key===`/`&&n?(e.preventDefault(),Ti?.focus(),Ti?.select()):e.key===`Escape`?N.isOpen()?N.stepBack():A?(e.preventDefault(),di()):wn.active?En(2e4):J.activeZone>=0&&ci(!0):e.key===`Enter`&&J.activeZone<0&&!N.isOpen()&&J.proxConstIdx>=0?ii(J.proxConstIdx,`fractal`):e.key===`1`?li(`street`):e.key===`2`?li(`crossing`):e.key===`3`?li(`rooftops`):e.key===`4`?li(`sky`):e.key.toLowerCase()===`r`?_i():e.key.toLowerCase()===`m`?vi?.click():e.key.toLowerCase()===`g`?N.open(`g`,0):e.key.toLowerCase()===`t`&&n&&Fi()))},{signal:a}),ie=(e,t)=>{let n=Hi(e,t);if(!n)return null;if(n.sign)return{kind:n.sign.kind===`k`?`kanji`:`word`,text:n.sign.text,word:n.sign.text,reading:n.sign.reading};if(n.kind===`k`){let e=G[n.id];return e?{kind:`kanji`,text:e.ch,char:e.ch,reading:e.on[0]||e.kun[0]?.replace(/\./g,``)||``}:null}return n.kind===`w`&&n.fw?{kind:`word`,text:n.fw.text,word:n.fw.text,reading:n.fw.reading}:null},re=e=>{if(e&&typeof e==`object`){je.clear(),Me.clear();for(let t of e.owned||e.mastered||[])Sh.test(t)&&je.add(t);for(let t of e.fragile||e.due||e.relearning||[])Sh.test(t)&&!je.has(t)&&Me.add(t);gr(!1)}},M.state.onInteract=()=>{A&&A.leg++,wn.active&&En(22e3),J.hasInteracted||(J.hasInteracted=!0,y=window.setTimeout(()=>Or?.classList.add(`is-fade`),3200))};let Zi=performance.now(),Qi=``,$i=0,ea=performance.now(),ta=!1,na={calls:0,triangles:0,points:0,lines:0};function ra(e){if(g)return;v=requestAnimationFrame(ra);let r=!!(document.hidden||t.paused?.());if(P.setPaused(r),r){ta||_.retire(),!ta&&k?.active&&k.interrupted(),!ta&&A&&(A.leg++,M.holdHere(),En(12e3)),ta=!0;return}ta&&(ta=!1,Zi=e,M.clearHeldInputs());let i=Math.min((e-Zi)/1e3,.05);Zi=e;let a=e*.001;Bi=a;let o=wh();M.update(i),k.tick(e),k?.active||Wi();let s=K.position.y,l=K.position.z,u=N.isOpen(),p=J.activeZone>=0,m=Ch((s-22)/96,0,1);ot.position.copy(K.position);let h=s<26?l<-26?`crossing`:`street`:s<125?`rooftops`:`sky`;if(h!==Qi&&(Qi=h,J.altitudeTier=h,c.dataset.tier=h,wr?.querySelectorAll(`.alt-btn`).forEach(e=>{e.classList.toggle(`is-active`,e.dataset.alt===h)}),h!==`street`&&Or?.classList.add(`is-fade`),Ci()),wr&&!u&&wr.classList.toggle(`is-dim`,p),J.morphing){let e=0,t=o?1:1-Math.exp(-i*6.2);for(let n=0;n<G.length;n++){let r=G[n],i=r.pos.distanceToSquared(r.targetPos);i>5e-4&&(r.pos.lerp(r.targetPos,t),i>e&&(e=i),Xn[n*3+0]=r.pos.x,Xn[n*3+1]=r.pos.y,Xn[n*3+2]=r.pos.z,At[n*3+0]=r.pos.x,At[n*3+1]=r.pos.y,At[n*3+2]=r.pos.z)}Qn.needsUpdate=!0,Ut.needsUpdate=!0;for(let e=0;e<nr.count;e++){let t=Ve[e];t.ki>=0&&t.offset&&(t.pos.copy(G[t.ki].pos).add(t.offset),ar[e*3+0]=t.pos.x,ar[e*3+1]=t.pos.y,ar[e*3+2]=t.pos.z)}sr.needsUpdate=!0,e<.015&&(J.morphing=!1)}J.focusBlend+=(+!!u-J.focusBlend)*Math.min(1,i*8.5),J.zoneBlend+=(+!!p-J.zoneBlend)*Math.min(1,i*5.8);let y=!p&&!u&&h===`sky`?xi():null,b=p?Fe[J.activeZone]:J.focusedKi>=0?Fe[G[J.focusedKi].constIdx]:y;p&&J.zoneOrder===`common`&&b&&J.zonePlanes[J.activePlaneIdx]?J.targetFocalDist=Qr(b,J.zonePlanes[J.activePlaneIdx]):J.targetFocalDist=p?Math.max(42,M.state.dist):Ch(M.state.dist*.92,55,225),J.focalDist+=(J.targetFocalDist-J.focalDist)*(o?1:Math.min(1,i*8.5)),D.update(a,i,K.position,J.zoneBlend,J.focusBlend,o),P.update(s,J.zoneBlend,D.isTrainCrossing()),pn>.01&&e>hn&&!He.classList.contains(`is-pointer`)&&(pn=0),mn=Math.min(1,mn+i*1.35),un.uniforms.uTime.value=a,un.uniforms.uProgress.value=mn,un.uniforms.uOpacity.value+=(pn*(1-J.zoneBlend)-un.uniforms.uOpacity.value)*Math.min(1,i*6.5);let x=-1;if(!u&&!p&&s>155&&M.state.dist<460&&z.order===`galaxy`){if(!A&&!wn.active&&!M.state.flight&&e>wn.cooldownUntil&&e-M.state.lastInputAt>5200){let e=An(-1);e&&Dn(e)}}else wn.active&&(p||u||s<110)&&En(12e3);if(wn.active){let t=wn.active,n=e-t.startedAt,r=o?1:Ch(n/t.durMs,0,1),i=t.durMs+3400,s=n>t.durMs?1-Ch((n-t.durMs)/3400,0,1):1;xn.uniforms.uTime.value=a,xn.uniforms.uProgress.value=r,xn.uniforms.uOpacity.value=.88*s*(1-J.focusBlend);let c=Math.min(t.entry.seq.length-1,Math.floor(r*t.entry.seq.length));x=t.entry.seq[c]?.ki??-1,c!==t.stepIdx&&(t.stepIdx=c,kn(t.entry,c)),n>=i&&!_.holding(Tn)&&En(18e3)}else xn.uniforms.uOpacity.value=0;let w=K.position.distanceTo(Nh),E=Ch((Math.max(M.state.dist,w)-280)/420,0,1),j=E*E*(3-2*E),ee=Ch(1-(s-18)/96,0,1);Xe.strength=z.bloomStrength*(.48+.44*ee+.16*j)*(1-J.zoneBlend*.58)*(1-J.focusBlend*.78),Xe.radius=z.bloomRadius,Xe.threshold=z.bloomThreshold;let te=z.order===`galaxy`;O.update({time:a,sky:m,zone:J.zoneBlend,focus:J.focusBlend,galaxy:te&&z.lens===`all`,reduced:o,light:[`hokusai`,`iwa`,`akafuji`,`shu`,`keyblock`,`rokusho`].includes(c.dataset.look||`hokusai`)});let ne=z.lens===`all`?1:.42,F=p&&(J.zoneOrder===`fractal`||J.zoneOrder===`constellation`)?1:0,re=F>.5?.34:.85,ie=F>.5?.36:.72,ae=F>.5?.42:.92;it.uniforms.uTime.value=o?0:a,it.uniforms.uNebulaStrength.value=z.nebulaIntensity,it.uniforms.uCityGlow.value=(1-J.zoneBlend*re)*(.36+.64*ee),it.uniforms.uSkyReveal.value=m,it.uniforms.uWideSkyBlend.value=j,Ot.uniforms.uTime.value=o?0:a,Ot.uniforms.uWideSkyBlend.value=j,Ot.uniforms.uIntensity.value=z.nebulaIntensity*(te?1:.35)*ne*(.28+.72*Math.max(m,j))*(1-J.zoneBlend*ie)*(1-J.focusBlend*.65)*(1-(O.root.visible?.35*m*(1-J.zoneBlend)*(1-J.focusBlend):0)),bt.uniforms.uTime.value=o?0:a,bt.uniforms.uGlow.value=z.starfieldGlow,bt.uniforms.uFocalDist.value=J.focalDist,bt.uniforms.uSkyReveal.value=m,bt.uniforms.uWideSkyBlend.value=j,bt.uniforms.uZoneDim.value=ne*(1-J.zoneBlend*ae)*(1-J.focusBlend*.72),Gt.uniforms.uTime.value=a,Gt.uniforms.uWideSkyBlend.value=j,Gt.uniforms.uSkyReveal.value=m,Gt.uniforms.uZoneBlend.value=J.zoneBlend,Gt.uniforms.uFocusBlend.value=J.focusBlend,Gt.uniforms.uHoverConst.value=J.hoveredConstIdx,Gt.uniforms.uActiveZone.value=J.activeZone,Gt.uniforms.uKeepOpenSky.value=F,an.uniforms.uWideSkyBlend.value=j,an.uniforms.uSkyReveal.value=m,an.uniforms.uZoneBlend.value=J.zoneBlend,an.uniforms.uFocusBlend.value=J.focusBlend,an.uniforms.uHoverConst.value=J.hoveredConstIdx,an.uniforms.uKeepOpenSky.value=F,an.uniforms.uOpacity.value=te?z.threadOpacity*Ch((s-24)/84,.08,1):0;let oe=J.zoneOrder===`fractal`||J.zoneOrder===`common`||J.zoneOrder===`constellation`||J.zoneOrder===`sound`;Mn.opacity=oe?J.zoneBlend*(1-J.focusBlend)*(J.zoneOrder===`fractal`?.36:J.zoneOrder===`common`?.22:.3):0,Wn.uniforms.uTime.value=a,Wn.uniforms.uOpacity.value=te?z.spiritOpacity*Ch((s-62)/95,0,1):0,Wn.uniforms.uWideSkyBlend.value=j,Wn.uniforms.uSkyReveal.value=m,Wn.uniforms.uFocusBlend.value=J.focusBlend,Wn.uniforms.uActiveZone.value=J.activeZone,Wn.uniforms.uZoneBlend.value=J.zoneBlend,Wn.uniforms.uHoverConst.value=J.hoveredConstIdx,er.uniforms.uTime.value=a,er.uniforms.uFocusIdx.value=J.focusedKi,er.uniforms.uHoverIdx.value=J.hoveredKi,er.uniforms.uFocusFamily.value=b?b.i:-1,er.uniforms.uFocusBlend.value=J.focusBlend,er.uniforms.uActiveZone.value=J.activeZone,er.uniforms.uZoneBlend.value=J.zoneBlend,er.uniforms.uLensMode.value=z.lens===`foundations`?1:z.lens===`mastery`?2:0,er.uniforms.uGlobalScale.value=z.kanjiScale,er.uniforms.uGoldGlow.value=z.goldGlow,er.uniforms.uFocalDist.value=J.focalDist,er.uniforms.uFogFar.value=z.fogFar,er.uniforms.uSkyReveal.value=m,er.uniforms.uWideSkyBlend.value=j,er.uniforms.uSentenceKi.value=x,er.uniforms.uKeepOpenSky.value=F,mr.uniforms.uTime.value=a,mr.uniforms.uFocusBlend.value=Math.max(J.focusBlend,F*.96),mr.uniforms.uActiveZone.value=J.activeZone,mr.uniforms.uZoneBlend.value=J.zoneBlend,mr.uniforms.uWordRange.value=z.wordRange,mr.uniforms.uGoldGlow.value=z.goldGlow,mr.uniforms.uFocalDist.value=J.focalDist,mr.uniforms.uWideSkyBlend.value=j;{let{w:e,h:t}=ce();pr(a,i,e,t,o)}if(Tr){let e=s>=(n?72:125)||p||u;if(Tr.classList.toggle(`is-hidden`,e),!e){let e=M.state.pivot.z,t=s>=24?`rooftops`:e<-84?`shrine`:e<-48?`crossing`:e<-20?`lane`:`street`;Tr.querySelectorAll(`[data-spot]`).forEach(e=>{e.classList.toggle(`is-active`,e.dataset.spot===t)})}}S.info.autoReset=!1,S.info.reset();let I=s<96&&J.zoneBlend<.88&&J.focusBlend<.9;D.streetMat.uniforms.uHasRefl.value=+!!I,I&&(qe.aspect=K.aspect,qe.fov=K.fov,qe.updateProjectionMatrix(),qe.position.set(K.position.x,-K.position.y,K.position.z),K.getWorldDirection(Je),Ye.copy(K.position).addScaledVector(Je,60),Ye.y=-Ye.y,qe.up.set(0,1,0),qe.lookAt(Ye),qe.updateMatrixWorld(),S.setRenderTarget(T),S.clear(),S.render(Ge,qe),S.setRenderTarget(null)),C.render(),na.calls=S.info.render.calls,na.triangles=S.info.render.triangles,na.points=S.info.render.points,na.lines=S.info.render.lines,u&&N.update(i);let{w:R,h:se}=ce(),B=Math.max(0,Number(t.foot?.()||0));B!==L.foot&&c.style.setProperty(`--foot`,`${B}px`),L.foot=B;let le=se*.5/Math.tan(H.degToRad(K.fov*.5)),ue=[];for(let e of t.clear?.()||[])ue.push({x:e[0]+e[2]*.5,y:e[1]+e[3]*.5,hw:e[2]*.5+10,hh:e[3]*.5+8});let de=R<=820,fe=Jr(R,se);for(let e of fe.boxes)ue.push(e);er.uniforms.uClear.value.set(1-2*fe.top/se,de?2*(B+56)/se-1:-9),fe.bar&&!de?er.uniforms.uBar.value.set(2*fe.bar.left/R-1,2*(fe.bar.left+fe.bar.w)/R-1,1-2*(fe.bar.top+fe.bar.h)/se):er.uniforms.uBar.value.set(9,9,9);let pe=de?26:72,V=de?R-8:R-138,me=fe.top,he=se-(de?16:72)-B;function ge(e,t,n,r){if(e-n<pe||e+n>V||t-r<me||t+r>he)return!1;for(let i=0;i<ue.length;i++){let a=ue[i];if(Math.abs(e-a.x)<n+a.hw+6&&Math.abs(t-a.y)<r+a.hh+4)return!1}return!0}let _e=new Set;if(J.showStreetReadings&&!u&&!p&&s<64){let e=D.signTargets.map((e,t)=>({sg:e,idx:t,d:K.position.distanceTo(e.pos)})).filter(e=>e.d>3&&e.d<64).sort((e,t)=>e.d-t.d);for(let t of e){if(_e.size>=12)break;if(Z.copy(t.sg.pos).project(K),Z.z<-1||Z.z>1)continue;let e=(Z.x*.5+.5)*R,n=(-Z.y*.5+.5)*se-16,r=Ir.get(t.idx);r||(r=document.createElement(`div`),r.className=`street-reading-tag`,r.innerHTML=`${Th(t.sg.reading||t.sg.text)}${f()?``:` <em>${Th(t.sg.meaning)}</em>`}`,vr.appendChild(r),Ir.set(t.idx,r));let{hw:i,hh:a}=Wr(r);ge(e,n-a,i,a)&&(ue.push({x:e,y:n-a,hw:i,hh:a}),_e.add(t.idx),r.style.display=``,r.style.left=`${e.toFixed(1)}px`,r.style.top=`${n.toFixed(1)}px`,r.style.opacity=`${Ch(1.15-t.d/72,.4,.96).toFixed(2)}`)}}for(let[e,t]of Ir.entries())_e.has(e)||(t.style.display=`none`);let ve=Ch((s-58)/90,0,1),ye=Math.max(M.state.dist,w),be=te&&!u&&!p&&ve>.08&&ye>345,xe=be?Ch((ye-345)/145,.45,.96)*ve:0,Se=[[0,0],[0,26],[0,-26],[56,0],[-56,0],[56,22],[-56,22],[56,-22],[-56,-22],[0,50],[0,-50],[92,0],[-92,0],[88,34],[-88,34],[88,-34],[-88,-34]];for(let e=0;e<Ne.length;e++){let t=Ne[e],n=String(t.name||``).split(`,`)[0],r=Nr.get(e);if(!r){r=document.createElement(`button`),r.type=`button`,r.className=`realm-arm-badge`;let i=`#${t.color.getHexString()}`;r.style.setProperty(`--realm-accent`,i),r.innerHTML=`
            <span class="realm-arm-ch">${Th(t.mark||``)}</span>
            <span class="realm-arm-txt">
              <span class="realm-arm-en">${Th(f()?Rh[t.mark]||``:n)}</span>
            </span>
          `,r.addEventListener(`click`,e=>{e.stopPropagation(),M.flyTo(t.center,225,{yaw:.03,pitch:.04,durationMs:920})}),vr.appendChild(r),Nr.set(e,r)}if(!be||(Z.set(t.center.x,t.center.y+68,t.center.z).project(K),Z.z<-1||Z.z>1)){r.style.display=`none`;continue}let i=(Z.x*.5+.5)*R,a=(-Z.y*.5+.5)*se,{hw:o,hh:s}=Wr(r),c=null;for(let[e,t]of Se){let n=Ch(i+e,pe+o,V-o),r=Ch(a+t,me+s,he-s);if(ge(n,r,o,s)){c={x:n,y:r};break}}c?(ue.push({x:c.x,y:c.y,hw:o,hh:s}),r.style.display=``,r.style.left=`${c.x.toFixed(1)}px`,r.style.top=`${c.y.toFixed(1)}px`,r.style.opacity=`${(xe*.72).toFixed(2)}`):r.style.display=`none`}let Ce=new Set;if(te&&!u&&!p&&ve>.05){let e=j>.3,t=M.state.dist<220,n=t?1:s<145?20:12,r=e?0:t?14:8,i=[],a=[],o=[];for(let e of Fe){let t=K.position.distanceTo(e.center);if(t<22||t>1350||((t<330||e.isMajor)&&o.push(e),!e.isMajor&&(e.n<n||t>440)))continue;let r=e.isMajor?-24:-13;if(Z.set(e.center.x,e.center.y+r,e.center.z).project(K),Z.z<-1||Z.z>1)continue;let s=(Z.x*.5+.5)*R,c=(-Z.y*.5+.5)*se;if(s<pe-36||s>V+36||c<me-24||c>he+24)continue;let l=(e.n*22+Re[e.i]*.6)/Math.max(80,t);e.isMajor?i.push({c:e,d:t,sx:s,sy:c,prio:l}):a.push({c:e,d:t,sx:s,sy:c,prio:l})}i.sort((e,t)=>t.prio-e.prio),a.sort((e,t)=>t.prio-e.prio);let c=[...i,...a].reduce((e,t)=>{let n=Math.hypot(t.sx-R*.5,t.sy-(me+he)*.5);return!e||n<e.far?{q:t,far:n}:e},null)?.q,l=[...i,...a].map(({c:e,d:t})=>{let n=e.figBox||{x0:e.center.x-e.radius3D*.6,x1:e.center.x+e.radius3D*.6,y0:e.center.y-e.radius3D*.6,y1:e.center.y+e.radius3D*.6};Z.set((n.x0+n.x1)*.5,(n.y0+n.y1)*.5,e.center.z).project(K);let r=le/Math.max(1,t)*.5;return{i:e.i,major:e.isMajor,x:(Z.x*.5+.5)*R,y:(-Z.y*.5+.5)*se,hw:(n.x1-n.x0)*r+3,hh:(n.y1-n.y0)*r+3}}),u=[];for(let e of o)for(let t of Be[e.i]||[]){Z.copy(t.posGalaxy).applyMatrix4(K.matrixWorldInverse);let e=-Z.z;if(e<6||e>330)continue;Z.applyMatrix4(K.projectionMatrix);let n=Math.min(t.baseScale*z.kanjiScale*1.12,e*.135)/e*le*.42;n>7&&u.push({x:(Z.x*.5+.5)*R,y:(-Z.y*.5+.5)*se,hw:n,hh:n})}let d=(e,t,n,r)=>u.every(i=>Math.abs(e-i.x)>n+i.hw||Math.abs(t-i.y)>r+i.hh),p=new Map(l.map(e=>[e.i,e])),m=(e,t,n,r,i)=>l.every(a=>!i&&!a.major||Math.abs(e-a.x)>n+a.hw||Math.abs(t-a.y)>r+a.hh),h=(t,n)=>{let r=t.c.gloss.split(`,`)[0].split(`/`)[0].trim(),i=Pr.get(t.c.i);if(!i){i=document.createElement(`button`),i.type=`button`,i.className=`const-badge${n?` is-major`:``}`;let e=`#${t.c.realmColor.getHexString()}`;i.style.setProperty(`--const-accent`,e);let a=t.c.nameJa?`<span class="const-badge-ja">${Th(t.c.nameJa)}</span>`:``;i.innerHTML=`
              <span class="const-badge-row">
                <span class="const-badge-ch">${Th(t.c.displaySign)}</span>
                ${f()?``:`<span class="const-badge-en">${Th(r)}</span>`}
                ${a}
                <span class="const-badge-cnt">${t.c.n}</span>
              </span>
            `,i.addEventListener(`pointerenter`,()=>{J.hoveredConstIdx=t.c.i}),i.addEventListener(`pointerleave`,()=>{J.hoveredConstIdx===t.c.i&&(J.hoveredConstIdx=-1)}),i.addEventListener(`click`,e=>{e.stopPropagation(),ii(t.c.i,`fractal`)}),vr.appendChild(i),Pr.set(t.c.i,i)}let{hw:a,hh:o}=Wr(i),s=null,c=p.get(t.c.i),l=c.y+c.hh+o*.72,u=c.y-c.hh-o*.72,h=[[c.x,l],[c.x-c.hw,l],[c.x+c.hw,l],[c.x,u],[c.x-c.hw,u],[c.x+c.hw,u],[c.x+c.hw+a+2,c.y],[c.x-c.hw-a-2,c.y],[c.x,l+o],[c.x,u-o]];for(let e of[!0,!1]){for(let t=-1;t<h.length;t++){if(t<0&&i._spot==null)continue;let n=t<0?i._spot:t,[r,l]=h[n],u=Ch(r,pe+a,V-a),f=Ch(l,me+o,he-o);if((Math.abs(u-c.x)>a+c.hw-8||Math.abs(f-c.y)>o*.7+c.hh)&&ge(u,f,a,o)&&d(u,f,a,o*.64)&&m(u,f,a*.94,o*.64,e)){s={x:u,y:f},i._spot=n;break}}if(s)break}if(!s)return!1;ue.push({x:s.x,y:s.y,hw:a,hh:o}),Ce.add(t.c.i);let g=J.hoveredConstIdx===t.c.i;i.classList.toggle(`is-wide-caption`,e),i.classList.toggle(`is-hovered`,g),i.style.display=``,i.style.left=`${s.x.toFixed(1)}px`,i.style.top=`${s.y.toFixed(1)}px`;let _=g?1:n?Ch(.84-t.d/3400,.66,.8):Ch(.98-t.d/900,.66,.86);return i.style.opacity=`${(_*ve).toFixed(2)}`,!0};c&&h(c,c.c.isMajor);for(let e of i)e!==c&&h(e,!0);let g=0;for(let e of a){if(g>=r)break;e!==c&&h(e,!1)&&g++}}for(let[e,t]of Pr.entries())Ce.has(e)||(t.style.display=`none`);let we=new Set;if(z.order===`sound`&&!u&&!p&&ve>.1){let e=[];for(let t of ze){if(!t.ch&&!t.reading)continue;let n=K.position.distanceTo(t.pos);if(n<28||n>760||(Z.set(t.pos.x,t.pos.y+12,t.pos.z).project(K),Z.z<-1||Z.z>1))continue;let r=(Z.x*.5+.5)*R,i=(-Z.y*.5+.5)*se;ge(r,i,46,18)&&e.push({sm:t,d:n,sx:r,sy:i,prio:t.count/Math.max(60,n)})}e.sort((e,t)=>t.prio-e.prio);for(let t of e.slice(0,18)){if(!ge(t.sx,t.sy,46,18))continue;ue.push({x:t.sx,y:t.sy,hw:46,hh:18}),we.add(t.sm.idx);let e=Fr.get(t.sm.idx);e||(e=document.createElement(`div`),e.className=`sound-cluster-badge`,e.innerHTML=`<b>${Th(t.sm.ch)}</b><span>${Th(t.sm.reading)}</span><em>${t.sm.count}</em>`,vr.appendChild(e),Fr.set(t.sm.idx,e)),e.style.display=``,e.style.left=`${t.sx.toFixed(1)}px`,e.style.top=`${t.sy.toFixed(1)}px`,e.style.opacity=`${Ch(1.1-t.d/740,.42,.94).toFixed(2)}`}}for(let[e,t]of Fr.entries())we.has(e)||(t.style.display=`none`);te&&!u&&!p&&s>125&&y&&!wn.active&&j<.35&&K.position.distanceTo(y.center)<145?(J.proxConstIdx!==y.i&&(J.proxConstIdx=y.i,Cr.innerHTML=d(`Go into <b>${Th(y.displaySign)}</b> ${Th(y.gloss)}, ${y.n} kanji →`,`<b>${Th(y.displaySign)}</b> の仲間へ（漢字${y.n}字）→`),Ci(y)),Cr.classList.remove(`is-hidden`)):(J.proxConstIdx=-1,Cr.classList.add(`is-hidden`));for(let e=0;e<Lr.length;e++){let t=Lr[e],n=J.zoneLabels[e];if(!n||!p||u||(Z.copy(n.pos).project(K),Z.z<-1||Z.z>1)){t.style.opacity=`0`;continue}let r=(Z.x*.5+.5)*R,i=(-Z.y*.5+.5)*se;r<36||r>R-(de?60:120)||i<Math.max(94,me+12)||i>se-56-B?t.style.opacity=`0`:(t.style.left=`${r.toFixed(1)}px`,t.style.top=`${i.toFixed(1)}px`,t.style.opacity=`${(J.zoneBlend*.85).toFixed(2)}`)}if(p&&(J.zoneOrder===`fractal`||J.zoneOrder===`constellation`)&&!u&&J.zoneBlend>.2&&Rr.length){let e=[[0,0],[0,-18],[0,18],[32,0],[-32,0],[32,-18],[-32,-18],[32,18],[-32,18],[0,-36],[0,36],[56,0],[-56,0],[56,-24],[-56,-24],[0,-58],[0,58],[84,0],[-84,0],[72,44],[-72,44],[72,-44],[-72,-44]],t=[];for(let e of Be[J.activeZone]||[]){let n=K.position.distanceTo(e.pos);if(n<6||n>260||(Z.copy(e.pos).project(K),Z.z<-1||Z.z>1||Math.abs(Z.x)>1.1||Math.abs(Z.y)>1.1))continue;let r=Fp(e.baseScale,n,z.kanjiScale)/n*le*.42;t.push({x:(Z.x*.5+.5)*R,y:(-Z.y*.5+.5)*se,hw:r,hh:r})}let n=(e,n,r,i)=>t.every(t=>Math.abs(e-t.x)>r+t.hw||Math.abs(n-t.y)>i+t.hh);for(let t=0;t<Rr.length;t++){let{el:r,sat:i}=Rr[t],s=o?0:Math.sin(a*.52+i.wi*.71)*.42;if(Z.set(i.pos.x,i.pos.y+s,i.pos.z).project(K),Z.z<-1||Z.z>1){r.style.display=`none`;continue}let c=K.position.distanceTo(i.pos);if(c<12||c>310){r.style.display=`none`;continue}let l=(Z.x*.5+.5)*R,u=(-Z.y*.5+.5)*se;if(l<pe-24||l>V+24||u<me+26||u>he+16){r.style.display=`none`;continue}let{hw:d,hh:f}=Wr(r),p=null;for(let t=-1;t<e.length;t++){if(t<0&&r._spot==null)continue;let i=t<0?r._spot:t,[a,o]=e[i],s=l+a,c=u+o;if(ge(s,c,d,f)&&n(s,c,d,f)){p={x:s,y:c},r._spot=i;break}}if(!p){r.style.display=`none`;continue}ue.push({x:p.x,y:p.y,hw:d,hh:f}),r.style.display=``,r.style.left=`${p.x.toFixed(1)}px`,r.style.top=`${p.y.toFixed(1)}px`;let m=Ch(1.12-c/285,.8,.96);r.style.opacity=`${(m*Ch(J.zoneBlend*1.15,0,1)).toFixed(2)}`}}else for(let e=0;e<Rr.length;e++)Rr[e].el.style.display=`none`;let Te=N.getCurrent(),Ee=J.zoneOrder===`fractal`?`Fractal Galaxy & Words`:J.zoneOrder===`common`?`Depth Corridor`:J.zoneOrder===`strokes`?`Stroke Planes`:J.zoneOrder===`sound`?`Reading Scrolls (読)`:`Fractal Galaxy`;if(kr&&(kr.textContent=Te?`${Te.kind===`w`?`Word Fork`:Te.kind===`k`?`Kanji World`:Te.kind===`p`?`Radical World`:`Particle World`}`:p?`${b?.displaySign||``} ${b?.gloss||``} · ${Ee}`:h===`street`?`Kyoto / Tokyo Night Alley`:h===`crossing`?`Kyoto Crossing · Viaduct & Train`:h===`rooftops`?`Rooftops & Higashiyama Mist`:j>.45?`Amanogawa River of Heaven · 8 Realms`:`Volumetric Night Cosmos`),$i++,e-ea>=600){let t=Math.round($i*1e3/(e-ea));Ar&&(Ar.textContent=`${t} fps`),$i=0,ea=e}}function ia(){if(g||!S||!C)return;let{w:e,h:t}=ce(),n=Math.min(window.devicePixelRatio||1,2);K.aspect=e/t,K.updateProjectionMatrix(),S.setPixelRatio(n),S.setSize(e,t,!1),C.setPixelRatio(n),C.setSize(e,t),T.setSize(Math.max(256,Math.floor(e*n*Ke)),Math.max(256,Math.floor(t*n*Ke))),bt.uniforms.uPixelRatio.value=n,Gt.uniforms.uPixelRatio.value=n,an.uniforms.uResolution.value.set(e*n,t*n),an.uniforms.uPixelRatio.value=n,D.cityBokehMat.uniforms.uPixelRatio.value=n}typeof ResizeObserver<`u`&&(x=new ResizeObserver(ia),x.observe(c)),window.addEventListener(`resize`,ia,{signal:a});function aa(e){M.holdHere(),zr(),t.onOpen?.(e)}try{typeof S.compileAsync==`function`&&await S.compileAsync(Ge,K)}catch{}g||(L.ready=!0,ae?.(!0),window.__SKY_LAB__={_api:R,_renderer:S,_renderStats:na,camera:K,appState:J,pickTargetAt:Hi,camCtrl:M,params:z,setOrder:wi,setLens:hi,enterZone:ii,setZoneOrder:si,exitZone:ci,flyAltitude:li,focusDepthPlane:ei,toggleReadings:_i,triggerSignFilaments:gn,followWordIntoSky:X,startLivingSentence:Dn,stopLivingSentence:En,pickLivingSentenceForView:An,soundscape:P,knownKanjiSet:je,fractal:N,starRecords:G,constRecords:Fe,constByKey:Ie,realmRecords:Ne,city:D,wordRows:ue,wordByText:_e,kanjiByChar:ve,partIdxByChar:Te,grammarList:Ce,livingSentences:Ee,risingNow:()=>ur.filter(e=>!e.out).map(e=>({text:e.fw.text,x:e.sx,y:e.sy,hw:e.hw-12,hh:e.hh-10,shown:cr[e.i]>.5,light:cr[e.i]}))},Ci(),v=requestAnimationFrame(ra))}return le().catch(e=>{g||(R.ok=!1,ae?.(!1),console.error(`Bunki Living Universe V9 mount failed:`,e),t.onFail?t.onFail(e):n&&(c.innerHTML=`<pre style="color:#f68;padding:24px">${Th(e.stack||e)}</pre>`))}),R}export{Hh as mountKyoto,Hh as mountKyotoCosmos};