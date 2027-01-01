import {revoke} from './revoke.mjs';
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
  // Each session has a unique object. Remove access before any network I/O.
  async close() {
    const s=this.ctx.storage;
    const pending=await s.transaction(async t=>{
      const v=await t.get('session');
      await t.delete('session');
      if(!v?.access) return await t.get('pending');
      const record={access:v.access,attempt:0};
      await t.put('pending',record);
      return record;
    });
    if(!pending) return 'absent';
    if(await revoke(this.env,pending.access)) {
      await s.delete('pending');
      return 'revoked';
    }
    if(pending.attempt>=3) {
      await s.delete('pending');
      console.warn('MH_REVOKE_UNCONFIRMED');
      return 'unconfirmed';
    }
    await s.setAlarm(Date.now()+60000*4**pending.attempt);
    await s.put('pending',{...pending,attempt:pending.attempt+1});
    return 'pending';
  }
  async alarm() {
    const v=await this.ctx.storage.get('session');
    if(v?.until>Date.now()) return this.ctx.storage.setAlarm(v.until);
    await this.close();
  }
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
