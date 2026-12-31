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
}
export default {fetch:safeHandle};
