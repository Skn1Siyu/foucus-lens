import {formatClock,teamEconomy} from '../../../core/analysis.mjs';
import {AbilityBar,HeroPortrait,ItemBar} from './CombatHud';
import {heroName} from './TacticalMap';
import type {Frame,Player,PlayerState} from './types';

type Props = {
  expanded:boolean;
  onToggle:()=>void;
  roster:Player[];
  frame:Frame|null;
  time:number;
  selected:string;
  onSelect:(id:string)=>void;
};
const money=(n:number)=>`${(n/1000).toFixed(1)}k`;
const kda=(p:PlayerState)=>`${p.kills} / ${p.deaths} / ${p.assists}`;
function Health({player}:{player?:PlayerState}){
  const percent=player && player.maxHealth>0 ? Math.max(0,Math.min(100,player.health/player.maxHealth*100)) : 0;
  return <span className="hp"><i style={{width:percent+'%'}}/></span>;
}

export function Scoreboard({roster,frame,selected,onSelect,time,expanded,onToggle}:Props){
  const economy=teamEconomy(frame);
  function squad(team:number){
    return <div id={'squad-'+team} className={'team-block team-'+team}>
      {roster.filter(p=>p.team===team).map(p=>{
        const state=frame?.players.find(q=>q.id===p.id);
        const hero=heroName(p.heroId);
        const name=p.name||hero;
        const worth=state?money(state.netWorth):'—';
        return <button key={p.id} aria-pressed={p.id===selected}
          className={`player-row ${p.id===selected?'selected':''} ${state&&!state.alive?'dead':''}`}
          onClick={()=>onSelect(p.id)}
          title={`${name} · ${hero} · ${state?kda(state):'—'}`}>
          <span className="player-name">{name}</span>
          <HeroPortrait className="hero-avatar" heroId={p.heroId} name={hero}/>
          <Health player={state}/>
          <b className="worth">{worth}</b>
          {expanded&&<>
            <span className="hero-line">{hero}</span>
            <small className="player-kda">{state?kda(state):'—'}</small>
            <AbilityBar player={state} heroId={p.heroId} frame={frame} time={time}/>
            <ItemBar items={state?.items}/>
          </>}
        </button>;
      })}
    </div>;
  }
  return <section className={expanded?'roster lineup':'roster'} aria-label="场上阵容">
      {squad(2)}
      <div className="score">
        <div className="live-clock" title="游戏计时"><b>{formatClock(frame?.clock)}</b></div>
        <div className="score-strip" title="团队经济">
          <span>琥珀之手 <b>{economy?money(economy.amber):'—'}</b></span>
          <span><b>{economy?money(economy.sapphire):'—'}</b> 蓝焰</span>
        </div>
        <button onClick={onToggle} aria-expanded={expanded} aria-controls="squad-2 squad-3">
          {expanded?'收起阵容':'全员详情'}
        </button>
      </div>
      {squad(3)}
    </section>;
}

export function HeroDetails({player,state,frame,time,follow,onFollow,showLoadout}:{
  showLoadout:boolean;player:Player;state?:PlayerState;frame:Frame|null;time:number;follow:boolean;onFollow:(v:boolean)=>void
}){
  const hero=heroName(player.heroId);
  return <section className={'panel hero-details team-'+player.team}>
    <div className="paper-title"><Sigil/><h2>英雄档案</h2><label>
      <input type="checkbox" aria-label="跟随所选英雄" checked={follow} onChange={e=>onFollow(e.target.checked)}/>跟随
    </label></div>
    <div className="hero-body">
      <div className="hero-id">
        <HeroPortrait heroId={player.heroId} name={hero}/>
        <div><strong>{hero}</strong><small title={player.name}>{player.name}</small></div>
        <b>Lv. {state?.level??'—'}</b>
      </div>
      <div className="vitals"><span>生命</span>{state?`${state.health} / ${state.maxHealth}`:'—'}</div>
      <Health player={state}/>
      <div className="selected-stats">
        <span>击杀 / 阵亡 / 助攻 <b>{state?kda(state):'—'}</b></span>
        <span>补刀 / 反补 <b>{state?`${state.lastHits} / ${state.denies}`:'—'}</b></span>
        <span>高度 Z <b>{state?.position?.[2].toFixed(0)??'未知'}</b></span>
      </div>
      {showLoadout&&<>
        <AbilityBar player={state} heroId={player.heroId} frame={frame} time={time}/>
        <ItemBar items={state?.items}/>
      </>}
    </div>
  </section>;
}

export function Sigil({kind='eye'}:{kind?:'eye'|'map'|'chart'|'star'}){
  return <svg className="sigil" viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
    {kind==='eye'?<>
      <path d="M1 16Q16 0 31 16Q16 32 1 16ZM4 10L8 12M9 5L12 10M16 2V9M23 5L20 10M28 10L24 12M5 22L8 20M10 27L12 22M16 30V23M22 27L20 22M27 22L24 20"/>
      <circle cx="16" cy="16" r="6"/><path fill="currentColor" d="M16 11L19 16L16 21L13 16Z"/>
    </>:kind==='map'?<>
      <circle cx="16" cy="16" r="11"/><path d="M1 16H7M25 16H31M16 1V7M16 25V31M8 24L13 13L24 8L19 19Z"/><path fill="currentColor" d="M13 13L24 8L19 19Z"/>
    </>:kind==='chart'?<>
      <path d="M3 25H29M6 22V16M11 22V12M16 22V16M21 22V11M26 22V7" strokeWidth="3"/>
      <path d="M3 13L11 6L16 10L26 2"/>
    </>:<path fill="currentColor" d="M16 1L18 11L25 7L21 14L31 16L21 18L25 25L18 21L16 31L14 21L7 25L11 18L1 16L11 14L7 7L14 11Z"/>}
  </svg>;
}
