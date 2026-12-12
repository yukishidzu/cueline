import { useCueline } from '@cueline/react';
import { useState } from 'react';
import type { Locale } from './i18n';

interface GameCard {
  id: string;
  cost: number;
  titleRu: string;
  titleEn: string;
  typeRu: string;
  typeEn: string;
  power: string;
}

const INITIAL_CARDS: GameCard[] = [
  { id: 'card-shield', cost: 1, titleRu: 'Рунический щит', titleEn: 'Runic Shield', typeRu: 'Защита', typeEn: 'Defense', power: '+4 DEF' },
  { id: 'card-drake', cost: 2, titleRu: 'Огненный дрейк', titleEn: 'Ember Drake', typeRu: 'Существо', typeEn: 'Creature', power: '5 ATK' },
  { id: 'card-bolt', cost: 1, titleRu: 'Искра эфира', titleEn: 'Aether Spark', typeRu: 'Заклинание', typeEn: 'Spell', power: '3 DMG' },
];

const EXTRA_DECK: GameCard[] = [
  { id: 'card-golem', cost: 2, titleRu: 'Каменный страж', titleEn: 'Stone Warden', typeRu: 'Существо', typeEn: 'Creature', power: '6 DEF' },
  { id: 'card-elixir', cost: 1, titleRu: 'Зелье хода', titleEn: 'Turn Elixir', typeRu: 'Артефакт', typeEn: 'Relic', power: '+2 MP' },
];

export function TabletopBoard({ locale }: { locale: Locale }) {
  const cueline = useCueline();
  const [turn, setTurn] = useState(1);
  const [mana, setMana] = useState(3);
  const [dice, setDice] = useState<[number, number]>([4, 5]);
  const [hand, setHand] = useState<GameCard[]>(INITIAL_CARDS);
  const [played, setPlayed] = useState<GameCard[]>([]);
  const [deckCount, setDeckCount] = useState(12);

  const isRu = locale === 'ru';

  const rollDice = () => {
    const d1 = Math.floor(Math.random() * 6) + 1;
    const d2 = Math.floor(Math.random() * 6) + 1;
    setDice([d1, d2]);
    if (d1 + d2 >= 8) setMana((m) => Math.min(6, m + 1));
  };

  const drawCard = () => {
    if (deckCount <= 0 || hand.length >= 5) return;
    const template = EXTRA_DECK[(turn + deckCount) % EXTRA_DECK.length]!;
    setHand((prev) => [...prev, { ...template, id: `${template.id}-${deckCount}` }]);
    setDeckCount((c) => c - 1);
  };

  const playCard = (card: GameCard) => {
    const effectiveCost = Math.min(mana, card.cost);
    setMana((m) => Math.max(0, m - effectiveCost));
    setHand((prev) => prev.filter((c) => c.id !== card.id));
    setPlayed((prev) => [...prev.slice(-3), card]);
  };

  const endTurn = () => {
    setTurn((t) => t + 1);
    setMana(3);
    if (hand.length < 3 && deckCount > 0) drawCard();
  };

  const resetTable = () => {
    cueline.stop();
    void cueline.resetProgress('tabletop-tutorial');
    void cueline.resetProgress('tabletop-beacons');
    void cueline.resetProgress('tabletop-coach');
    setTurn(1);
    setMana(3);
    setDice([4, 5]);
    setHand(INITIAL_CARDS);
    setPlayed([]);
    setDeckCount(12);
  };

  return (
    <section className="tabletop-section" data-cueline="tabletop-showcase">
      <div className="lab-heading">
        <div>
          <p className="eyebrow">{isRu ? 'СТЕНД ДЛЯ НАСТОЛОК · ПРЕСЕТ TABLETOP' : 'BOARD GAME SHOWCASE · TABLETOP PRESET'}</p>
          <h2>{isRu ? 'Интерактивный стол: туры, маячки и контекстный подсказчик' : 'Interactive Tabletop: Tours, Beacons & Coach Hints'}</h2>
          <p className="lab-intro">
            {isRu
              ? 'Сценарии загружены из единого файла src/cueline.config.yaml. Запустите интерактивное обучение с автопереходом по клику на кубики и карты, включите маячки правил или откройте расширение Cueline Studio (Side Panel в панели браузера или F12 -> Cueline), чтобы кликнуть по блокам на экране и сохранить конфиг.'
              : 'Loaded from the unified src/cueline.config.yaml bundle. Run the auto-advancing tutorial, toggle rule beacons, or open the Cueline Studio browser extension (Side Panel or F12 -> Cueline) to pick blocks on screen and save your config.'}
          </p>
        </div>
        <div className="lab-actions">
          <button className="tabletop-btn-gold" type="button" onClick={() => void cueline.start('tabletop-tutorial')}>
            {isRu ? 'Обучение партии (advanceOn)' : 'Interactive Tutorial'}
          </button>
          <button className="lab-reset" type="button" onClick={() => void cueline.start('tabletop-beacons')}>
            {isRu ? 'Маячки правил (beacons)' : 'Rule Beacons'}
          </button>
          <button className="lab-reset" type="button" onClick={() => void cueline.start('tabletop-coach')}>
            {isRu ? 'Совет хода (coach)' : 'Turn Coach Hint'}
          </button>
          <button className="lab-reset" type="button" onClick={resetTable}>
            {isRu ? 'Сброс стола' : 'Reset Table'}
          </button>
        </div>
      </div>

      <div id="tabletop-arena" className="tabletop-arena" data-cueline="tabletop-arena">
        <div className="tabletop-hud">
          <div id="tabletop-mana" className="tabletop-resource" data-cueline="mana-pool">
            <span className="tabletop-res-label">{isRu ? 'Кристаллы маны' : 'Mana Crystals'}</span>
            <strong className="tabletop-res-val">{mana} / 6 💎</strong>
          </div>

          <div className="tabletop-turn-banner">
            <span>{isRu ? `РАУНД ${turn}` : `ROUND ${turn}`}</span>
            <strong>{isRu ? 'Фаза разыгрывания' : 'Action Phase'}</strong>
          </div>

          <div className="tabletop-hud-actions">
            <button
              id="tabletop-deck"
              type="button"
              className="tabletop-deck-btn"
              data-cueline="draw-deck"
              onClick={drawCard}
            >
              <span>🂠 {isRu ? 'Колода' : 'Deck'}</span>
              <strong>{deckCount}</strong>
            </button>

            <button
              id="tabletop-dice-btn"
              type="button"
              className="tabletop-dice-btn"
              data-cueline="dice-cup"
              onClick={rollDice}
            >
              <span className="dice-faces">🎲 {dice[0]} + {dice[1]}</span>
              <small>{isRu ? 'Бросить 2d6' : 'Roll 2d6'}</small>
            </button>
          </div>
        </div>

        <div className="tabletop-field" data-cueline="battlefield">
          {played.length === 0 ? (
            <p className="tabletop-empty">
              {isRu ? 'Поле стола свободно — сыграйте карту из руки ниже' : 'Tabletop center is clear — play a card from your hand below'}
            </p>
          ) : (
            <div className="tabletop-played-cards">
              {played.map((card, i) => (
                <div key={`${card.id}-played-${i}`} className="tabletop-played-token">
                  <span>{isRu ? card.typeRu : card.typeEn}</span>
                  <strong>{isRu ? card.titleRu : card.titleEn}</strong>
                  <em>{card.power}</em>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="tabletop-bottom">
          <div id="tabletop-hand" className="tabletop-hand" data-cueline="player-hand">
            {hand.map((card) => (
              <button
                key={card.id}
                id={card.id}
                type="button"
                className="tabletop-card"
                data-card-cost={String(card.cost)}
                onClick={() => playCard(card)}
              >
                <div className="tabletop-card-top">
                  <span className="tabletop-card-type">{isRu ? card.typeRu : card.typeEn}</span>
                  <span className="tabletop-card-cost">{card.cost}💎</span>
                </div>
                <strong className="tabletop-card-title">{isRu ? card.titleRu : card.titleEn}</strong>
                <span className="tabletop-card-power">{card.power}</span>
              </button>
            ))}
          </div>

          <button
            id="tabletop-end-turn"
            type="button"
            className="tabletop-end-btn"
            data-cueline="end-turn"
            onClick={endTurn}
          >
            {isRu ? 'Завершить ход →' : 'End Turn →'}
          </button>
        </div>
      </div>
    </section>
  );
}
