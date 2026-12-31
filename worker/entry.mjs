import {DurableObject} from 'cloudflare:workers';
import {safeHandle} from './auth.mjs';

export class Session extends DurableObject {
  async save(record) {
    const s=this.ctx.storage;
    await s.setAlarm(record.until);
    await s.put('session',record);
  }
  async current() {
    const value=await this.ctx.storage.get('session');
    return value && Date.now()<value.until ? value : null;
  }
  async take() {
    return this.ctx.storage.transaction(async t=>{
      const value=await t.get('session');
      await t.delete('session');
      return value && Date.now()<value.until ? value : null;
    });
  }
  async alarm() {await this.ctx.storage.deleteAll()}
  // One fixed record per bucket. Never log or persist raw request IPs, cookies or OAuth codes.
  async allow(limit) {
    const minute=Math.floor(Date.now()/60000);
    return this.ctx.storage.transaction(async t=>{
      const previous=await t.get('bucket');
      const used=previous?.minute===minute ? previous.used : 0;
      if(used>=limit) return false;
      await t.put('bucket',{minute,used:used+1});
      return true;
    });
  }
}
export default {fetch:safeHandle};
