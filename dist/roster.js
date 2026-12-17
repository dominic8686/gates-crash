'use strict';

// Who is in the game. Heroes are the runners the player can choose; every boss gets a stretch of the run.
const roster = {
  rob: {name:'Rob Braxman', team:'heroes', affiliation:'Braxtech'},
  dominic: {name:'Dominic Gingras', team:'heroes', affiliation:'Braxtech'},
  linus: {name:'Linus Torvalds', team:'heroes', affiliation:'Linux'},
  phil: {name:'Phil Zimmermann', team:'heroes', affiliation:'PGP'},
  edward: {name:'Edward Snowden', team:'heroes', affiliation:'Privacy advocate'},
  richard: {name:'Richard Stallman', team:'heroes', affiliation:'GNU'},
  bill: {name:'Bill Gates', team:'bosses', affiliation:'Microsoft'},
  sam: {name:'Sam Altman', team:'bosses', affiliation:'OpenAI'},
  jensen: {name:'Jensen Huang', team:'bosses', affiliation:'NVIDIA'},
  mark: {name:'Mark Zuckerberg', team:'bosses', affiliation:'Meta'},
  jeff: {name:'Jeff Bezos', team:'bosses', affiliation:'Amazon'},
  elon: {name:'Elon Musk', team:'bosses', affiliation:'Tesla / SpaceX'}
};
const heroIds = Object.keys(roster).filter(id => roster[id].team === 'heroes');

// The run, in order. Each boss owns one sixth of the course and throws his own hazards.
//   alias   the name shown in the game
//   tint    his glow, platform light and caption colour
//   say     the tip shown when his stretch begins
//   down    caption when his platform fails; ko: caption when the runner knocks him out
//   course  the hazards and terrain of his stretch, in order (the letters are explained in run.js)
const villains = [
  {id:'bill', alias:'Captain Blue Screen', tint:'#5aa9ff', say:'Jump the pop-ups, dash through the blue screens',
    down:'His system just crashed', ko:'Rebooted!', course:'btHhbWptuh'},
  {id:'mark', alias:'The Like Collector', tint:'#8f9bff', say:'Slide under the likes, jump the dislikes',
    down:'His feed just went dark', ko:'Unfollowed!', course:'lhStWlfhsl'},
  {id:'sam', alias:'The Token Tycoon', tint:'#39d6c4', say:'His tokens bounce, roll and fly',
    down:'He ran out of tokens', ko:'Rate limited!', course:'trhpWHurth'},
  {id:'jensen', alias:'The Chip Baron', tint:'#9be04a', say:'Hot chips incoming, high and low',
    down:'His chips are down', ko:'Overclocked!', course:'bhlSrWwghbl'},
  {id:'jeff', alias:'PrimeTimeBoss', tint:'#ffa23c', say:'Dodge his deliveries',
    down:'His platform just ran out of time', ko:'Delivered!', course:'bdtHrWpdst'},
  {id:'elon', alias:'The Rocket Man', tint:'#ff4d6a', say:'His cars and rockets want to run you down',
    down:'His launch was scrubbed', ko:'Liftoff!', course:'clhSnWwuchl'}
];

function readChoice(key, valid, fallback) {
  try {
    const saved = localStorage.getItem('gates-' + key);
    if (valid.includes(saved)) return saved;
  } catch {}
  return fallback;
}
function saveChoice(key, value) {
  try { localStorage.setItem('gates-' + key, value); } catch {}
}
// The runner picked on the start screen. It is remembered between visits.
const lineup = {player: readChoice('fighter', heroIds, 'dominic')};
