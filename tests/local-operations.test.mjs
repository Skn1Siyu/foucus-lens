import test from 'node:test';
import assert from 'node:assert/strict';
import initSql from 'sql.js';
import {SqlAdapter} from '../core/sql-adapter.mjs';
import {ReviewStore} from '../core/store.mjs';
import {pack,unpack,anonymizeStore} from '../core/web-package.mjs';
const SQL=await initSql();
const chat = {id:'e-chat',time:1,clock:-5,kind:'chat',source:'ChatMsg',actor:'7656119',team:2,
  detail:{text:'Private text in team chat',allChat:false,playerSlot:0,laneColor:null}};
const kill = {id:'e-kill',time:1,kind:'kill',actor:'7656119'};
function addEvents(store) {
  const insert=store.db.prepare('INSERT INTO events VALUES (?,?,?,?)');
  for(const event of [chat,kill])insert.run(event.id,event.time,event.kind,JSON.stringify(event));
  store.set('metadata',{...store.get('metadata'),events:2,capabilities:{chat:true,kills:true},rawCounts:{chat:1,kill:1}});
}
function fixture(){const s=new ReviewStore(new SqlAdapter(new SQL.Database()));s.set('metadata',{schemaVersion:1,matchId:'123',build:10932,source:{fileName:'private.dem',bytes:10,sha256:'hash'},capabilities:{}});s.db.prepare('INSERT INTO players VALUES (?,?)').run('7656119',JSON.stringify({id:'7656119',name:'Private Nick',steamId:'7656119',team:2}));s.db.prepare('INSERT INTO frames VALUES (?,?,?)').run(1,64,JSON.stringify({time:1,players:[]}));s.db.prepare('INSERT INTO entity_updates(time,id,category,action,payload) VALUES (?,?,?,?,?)').run(1,'entity','boss','update',JSON.stringify({time:1,entity:{id:'entity'}}));s.saveAnnotation({id:'note',kind:'bookmark',text:'private note',time:1});return s;}
test('Desktop-compatible packages preserve database and reject tampering',async()=>{const s=fixture();try{const bytes=s.db.database.export(),encoded=await pack(bytes,s.get('metadata'));assert.deepEqual(await unpack(encoded),bytes);const corrupted=encoded.slice(0,-20);await assert.rejects(()=>unpack(corrupted));}finally{s.close();}});
test('Anonymous export removes names, Steam IDs and notes without mutating source',()=>{const s=fixture(),copy=new ReviewStore(new SqlAdapter(new SQL.Database(s.db.database.export())));try{anonymizeStore(copy);assert.equal(copy.players()[0].name,'玩家 1');assert.equal(copy.players()[0].steamId,'');assert.equal(copy.annotations()[0].text,'');assert.equal(copy.get('metadata').source.fileName,undefined);assert.equal(s.players()[0].name,'Private Nick');assert.equal(s.annotations()[0].text,'private note');}finally{s.close();copy.close();}});
test('Chat survives normal packages and is removed from anonymous databases and metadata',async()=>{
  const source=fixture();
  try {
    addEvents(source);
    const metadata=source.get('metadata');
    const bytes=await unpack(await pack(source.db.database.export(),metadata));
    const copy=new ReviewStore(new SqlAdapter(new SQL.Database(bytes)));
    try {
      assert.deepEqual(copy.events(),[chat,kill]);
      assert.deepEqual(copy.get('metadata'),metadata);
      anonymizeStore(copy);
      assert.deepEqual(copy.events(),[{...kill,actor:'player-1'}]);
      const anonymous=copy.get('metadata');
      assert.deepEqual(anonymous.capabilities,{chat:false,kills:true});
      assert.deepEqual(anonymous.rawCounts,{kill:1});
      assert.equal(anonymous.events,1);
      assert.equal(anonymous.source.anonymized,true);
      const anonymousBytes=await unpack(await pack(copy.db.database.export(),anonymous,true));
      assert.equal(Buffer.from(anonymousBytes).includes(chat.detail.text),false);
      assert.deepEqual(source.events(),[chat,kill]);
      assert.deepEqual(source.get('metadata'),metadata);
    } finally {copy.close();}
  } finally {source.close();}
});
test('Replay window queries and annotation deletion retain expected state',()=>{const s=fixture();try{assert.equal(s.frame(1).time,1);assert.equal(s.frames(0,2).length,1);s.deleteAnnotation('note');assert.deepEqual(s.annotations(),[]);}finally{s.close();}});
