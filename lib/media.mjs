import {validateRaster} from "./raster.mjs";
export const maxMedia=1048576, maxCaption=65536;
const ascii=(bytes,start,end)=>String.fromCharCode(...bytes.subarray(start,end));
function expect(ok){if(!ok)throw new Error("Định dạng hoặc nội dung tệp phương tiện không hợp lệ.");}
function dimensions(width,height){
  expect(width>0&&height>0&&width<=4096&&height<=4096&&width*height<=4000000);
  return {width,height};
}
function jpeg(bytes){
  const data=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  expect(bytes.length>=4&&data.getUint16(0)===0xffd8);
  let offset=2, scanning=false, frame, components, scans=0, segments=0;
  while(offset<bytes.length){
    if(scanning) {
      const marker=bytes.indexOf(0xff,offset);
      expect(marker!==-1);
      offset=marker;
    }
    expect(bytes[offset++]===0xff);
    while(bytes[offset]===0xff)offset++;
    const tag=bytes[offset++];
    if(scanning&&(tag===0||(tag>=0xd0&&tag<=0xd7)))continue;
    if(tag===0xd9){
      expect(frame&&scans>0&&offset===bytes.length);
      return frame;
    }
    scanning=false;
    expect(++segments<=512&&offset+2<=bytes.length);
    const length=data.getUint16(offset), start=offset+2, end=offset+length;
    expect(length>=2&&end<=bytes.length);
    if(tag===0xc0||tag===0xc2){
      expect(!frame&&length>=8&&bytes[start]===8);
      components=bytes[start+5];
      expect([1,3].includes(components)&&length===8+3*components);
      frame=dimensions(data.getUint16(start+3),data.getUint16(start+1));
    }else if(tag===0xda){
      expect(frame&&length>=8&&length===6+2*bytes[start]&&bytes[start]>=1&&bytes[start]<=components&&++scans<=64);
      scanning=true;
    }else if(tag===0xdb||tag===0xc4){
      expect(length>=4);
    }else if(tag===0xdd) {
      expect(length===4);
    }else if(tag===0xe0) {
      expect(length===16&&ascii(bytes,start,start+5)==="JFIF\0"&&!bytes[end-1]&&!bytes[end-2]);
    }else if(tag===0xe1||tag===0xed){
      // Preserve bounded Exif/Photoshop headers in the existing photographs.
      // APP segments are never interpreted as markup by the publisher.
      const signature=tag===0xe1?"Exif\0\0":"Photoshop 3.0\0";
      expect(length<=512&&!frame&&ascii(bytes,start,start+signature.length)===signature);
      expect(!/[<>]|-----BEGIN|github_pat_|\bgh[pousr]_/i.test(ascii(bytes,start,end)));
    }else expect(false);
    offset=end;
  }
  expect(false);
}
function webp(bytes){
  expect(bytes.length>=26&&ascii(bytes,0,4)==="RIFF"&&ascii(bytes,8,12)==="WEBP");
  const data=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  expect(data.getUint32(4,true)===bytes.length-8);
  const length=data.getUint32(16,true), end=20+length;
  expect(end+(length%2)===bytes.length&&(!(length%2)||bytes[end]===0));
  const type=ascii(bytes,12,16);
  if(type==="VP8 "){
    expect(length>10&&!(bytes[20]&1)&&ascii(bytes,23,26)==="\x9d\x01\x2a");
    return dimensions(data.getUint16(26,true)&16383,data.getUint16(28,true)&16383);
  }
  expect(type==="VP8L"&&length>5&&bytes[20]===0x2f);
  const info=data.getUint32(21,true);
  expect((info>>>29)===0);
  return dimensions(1+(info&16383),1+((info>>>14)&16383));
}
function captions(bytes){
  expect(bytes.length<=maxCaption);
  const content=new TextDecoder("utf-8",{fatal:true}).decode(bytes).replaceAll("\r\n","\n");
  expect(!/[\x00-\x08\x0b-\x1f\u202a-\u202e\u2066-\u2069]/.test(content));
  const [header,...blocks]=content.trimEnd().split(/\n{2,}/);
  expect(header==="WEBVTT"&&blocks.length>0&&blocks.length<=500);
  function timestamp(value){
    expect(/^(?:\d{2}:)?[0-5]\d:[0-5]\d\.\d{3}$/.test(value));
    return value.split(":").reduce((sum,part)=>sum*60+Number(part),0);
  }
  for(const block of blocks){
    const lines=block.split("\n");
    const index=lines[0].includes(" --> ")?0:1;
    if(index===1)expect(/^[a-zA-Z0-9_-]{1,80}$/.test(lines[0]));
    const stamps=lines[index]?.split(" --> ")||[];
    expect(stamps.length===2&&timestamp(stamps[0])<timestamp(stamps[1])&&lines.length>index+1);
    expect(lines.slice(index+1).every(line=>line.length<=1000&&!/[<>]/.test(line)));
  }
}
export async function validateMedia(path,bytes){
  expect(bytes instanceof Uint8Array&&bytes.length>0&&bytes.length<=maxMedia);
  if(path.endsWith(".png"))return validateRaster(path,bytes);
  if(/\.jpe?g$/.test(path))return jpeg(bytes);
  if(path.endsWith(".webp"))return webp(bytes);
  if(path.endsWith(".vtt"))return captions(bytes);
  expect(false);
}
