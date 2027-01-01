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
  // One receipt per reason, never a session handle, identity, credential or request.
  async recordClose(reason,until,outcome) {
    if(!['expiry','logout','rotation','access'].includes(reason) ||
       !Number.isSafeInteger(until) || !['revoked','pending','unconfirmed'].includes(outcome)) return;
    await this.ctx.storage.put('last:'+reason,{
      expiresAt:new Date(until).toISOString(),checkedAt:new Date().toISOString(),outcome
    });
  }
  async receipts() {
    const values=await this.ctx.storage.list({prefix:'last:',limit:4});
    return Object.fromEntries([...values].map(([k,v])=>[k.slice(5),v]));
  }
  async close(reason) {
    const s=this.ctx.storage;
    const pending=await s.transaction(async t=>{
      const v=await t.get('session');
      await t.delete('session');
      if(!v?.access) return await t.get('pending');
      const record={access:v.access,attempt:0,reason:Date.now()>=v.until?'expiry':reason,until:v.until};
      await t.put('pending',record);
      return record;
    });
    if(!pending) return 'absent';
    const finish=async outcome=>{
      try {
        await this.env.SESSIONS.getByName('audit:closures').recordClose(pending.reason,pending.until,outcome);
      } catch {console.warn('MH_RECEIPT_UNAVAILABLE')}
      return outcome;
    };
    if(await revoke(this.env,pending.access)) {
      await s.delete('pending');
      return finish('revoked');
    }
    if(pending.attempt>=3) {
      await s.delete('pending');
      console.warn('MH_REVOKE_UNCONFIRMED');
      return finish('unconfirmed');
    }
    await s.setAlarm(Date.now()+60000*4**pending.attempt);
    await s.put('pending',{...pending,attempt:pending.attempt+1});
    return finish('pending');
  }
  async alarm() {
    const v=await this.ctx.storage.get('session');
    if(v?.until>Date.now()) return this.ctx.storage.setAlarm(v.until);
    await this.close('expiry');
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
