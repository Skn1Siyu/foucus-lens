import {useMemo, useState} from 'react';
import {formatClock} from '../../../core/analysis.mjs';
import {HeroPortrait} from './CombatHud';
import {heroName} from './TacticalMap';
import type {GameEvent, Player, Summary} from './types';

const filters = [
  ['all', '全部'],
  ['public', '全体'],
  ['team', '队内'],
  ['amber', '琥珀之手'],
  ['sapphire', '蓝焰'],
] as const;
type Filter = typeof filters[number][0];

interface Props {
  chatEvents: GameEvent[];
  metadata: Summary['metadata'];
  roster: Player[];
  time: number;
  onSeek: (time: number) => void;
}

export default function ChatPanel({chatEvents, metadata, roster, time, onSeek}: Props) {
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const anonymous = metadata.source?.anonymized;
  const hasChat = metadata.capabilities?.chat;

  const messages = useMemo(() => {
    if (anonymous || !hasChat) return [];
    const players = new Map(roster.map(player => [player.id, player]));
    const keyword = search.trim().toLowerCase();
    return chatEvents.flatMap(event => {
      const {text, allChat, playerSlot} = event.detail;
      if (typeof text !== 'string') return [];
      const speaker = event.actor ? players.get(event.actor) : undefined;
      const team = event.team ?? speaker?.team;
      const teamName = team === 2 ? '琥珀之手' : team === 3 ? '蓝焰' : '未知队伍';
      if ((filter === 'public' && allChat !== true) || (filter === 'team' && allChat === true)
        || (filter === 'amber' && team !== 2) || (filter === 'sapphire' && team !== 3)) return [];

      const fallback = typeof playerSlot === 'number' && Number.isInteger(playerSlot) && playerSlot >= 0
        ? `玩家 #${playerSlot + 1}` : '未知玩家';
      const name = speaker?.name || fallback;
      const hero = speaker ? heroName(speaker.heroId) : '';
      if (keyword && ![text, name, hero].some(value => value.toLowerCase().includes(keyword))) return [];
      return [{event, text, allChat, speaker, name, hero, team, teamName}];
    });
  }, [anonymous, hasChat, chatEvents, roster, filter, search]);

  return <section className="chat-panel" aria-label="游戏内聊天">
    <div className="section-title">
      <h2>游戏内聊天</h2>
      <span>{anonymous ? 0 : chatEvents.length} 条</span>
    </div>
    {anonymous ? <p className="hint">匿名工程已清除游戏内聊天记录。</p>
      : !hasChat ? <p className="hint">此旧工程未包含聊天记录字段。重新导入原始 .dem 后即可查看游戏内文字聊天。</p>
      : chatEvents.length === 0 ? <p className="hint">本局未观测到游戏内文字聊天。</p>
      : <>
        <div className="chat-filters" role="group" aria-label="聊天频道和队伍">
          {filters.map(([id, label]) => <button key={id} aria-pressed={filter === id}
            onClick={() => setFilter(id)}>{label}</button>)}
        </div>
        <input className="chat-search" type="search" aria-label="筛选聊天"
          placeholder="筛选内容或玩家…" value={search} onChange={event => setSearch(event.target.value)}/>
        {messages.length === 0 ? <p className="hint">没有匹配的聊天记录。</p>
          : <div className="chat-list" aria-label="聊天记录">
            {messages.map(({event, text, allChat, speaker, name, hero, team, teamName}) => {
              const active = event.time <= time && time - event.time <= 10;
              return <button key={event.id} className={`chat-row team-${team ?? 'unknown'}${active ? ' active' : ''}`}
                onClick={() => onSeek(event.time)}>
                <span className="chat-meta">
                  <time>{formatClock(event.clock)}</time>
                  <span className="chat-channel">{allChat === true ? '全体' : '队内'}</span>
                  <span className="chat-team" role="img" title={teamName} aria-label={teamName}/>
                </span>
                <span className="chat-speaker">
                  <HeroPortrait className="hero-avatar" heroId={speaker?.heroId ?? 0} name={hero || name}/>
                  <span><strong>{name}</strong>{hero && <small>{hero}</small>}</span>
                </span>
                <span className="chat-message">{text}</span>
              </button>;
            })}
          </div>}
      </>}
  </section>;
}
