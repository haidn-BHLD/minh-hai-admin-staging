const magic = [137,80,78,71,13,10,26,10];
function expect(ok) { if (!ok) throw new Error("Ảnh PNG không hợp lệ hoặc vượt giới hạn."); }
const table = Array.from({length:256}, (_, n) => {
  for (let bit=0;bit<8;bit++) n = (n>>>1) ^ ((n&1) ? 0xedb88320 : 0);
  return n>>>0;
});
export async function validateRaster(path, bytes) {
  expect(path.endsWith(".png") && bytes.length<=524288 && magic.every((v,i)=>bytes[i]===v));
  const view = new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  let at=8, width, height, row, end=false;
  const chunks=[];
  while (at < bytes.length) {
    expect(at+12<=bytes.length && chunks.length<256 && !end);
    const size=view.getUint32(at);
    const next=at+size+12;
    expect(next<=bytes.length);
    const name=String.fromCharCode(...bytes.subarray(at+4,at+8));
    let crc=0xffffffff;
    for(let i=at+4;i<next-4;i++) crc=(crc>>>8)^table[(crc^bytes[i])&255];
    expect(((crc^0xffffffff)>>>0)===view.getUint32(next-4));
    if (at===8 && name==="IHDR") {
      expect(size===13);
      width=view.getUint32(at+8); height=view.getUint32(at+12);
      const mode=bytes[at+17], channels={0:1,2:3,4:2,6:4}[mode];
      expect(width>0 && height>0 && width<=4096 && height<=4096 && width*height<=4000000 &&
        bytes[at+16]===8 && channels && bytes.subarray(at+18,at+21).every(v=>v===0));
      row=width*channels+1;
    } else if (width && name==="IDAT") {
      chunks.push(bytes.subarray(at+8,next-4));
    } else {
      expect(name==="IEND" && size===0 && chunks.length>0 && next===bytes.length);
      end=true;
    }
    at=next;
  }
  expect(end);
  const stream=new Blob(chunks).stream().pipeThrough(new DecompressionStream("deflate")).getReader();
  let position=0;
  try {
    while(true) {
      const {value,done}=await stream.read();
      if(done) break;
      expect(position+value.length<=row*height);
      for(let i=(row-position%row)%row;i<value.length;i+=row) expect(value[i]<=4);
      position+=value.length;
    }
    expect(position===row*height);
  } finally { await stream.cancel(); }
  return {width,height};
}
