'use strict';
const taunts = (() => {
 const voices={pip:'a playful nervous beginner',rosa:'a cheeky park player',viktor:'a smug sarcastic club player',stockfish:'a dry sarcastic computer'};
 function classify(best,played,forced=false) {
  if (played?.mate < 0) return forced || best?.mate < 0 ? 'forced loss' : 'big blunder';
  if (forced) return 'forced move';
  if(!Number.isFinite(best?.score)||!Number.isFinite(played?.score))return 'move';
  const loss=Math.max(0,best.score-played.score);
  if(loss>=300)return 'big blunder';
  if(loss>=100)return 'blunder';
  if(loss<=30)return 'good move';
  return 'move';
 }
 const tasks = {
  greeting: 'Challenge me to a game of chess.',
  'big blunder': 'Roast me for a major chess blunder.',
  blunder: 'Tease me for a chess mistake.',
  'good move': 'Give my strong chess move some grudging credit.',
  move: 'React to my playable chess move with a dry joke.',
  win: 'Celebrate beating me at chess.',
  loss: 'Grudgingly congratulate me on beating you at chess.',
  draw: 'React to our chess game ending in a draw.'
 };
 const strongLanguage = /\b(?:fuck(?:s|ed|ing|er|ers|wit|wits)?|(?:bull|horse|dog)?shit(?:s|ty|show|head)?|cunts?|twats?|wankers?|dickheads?|pricks?|bollocks)\b/i;
 const offensiveLines = {
  'forced loss': ['Well, shit. Checkmate is forced from here.'],
  'forced move': ['You had one fucking move.'],

  greeting: [
   'Right, move a fucking piece before the pawns start charging rent.',
   'Your move, you magnificent dickhead. Try to keep the king out of the bin.',
   'Go on then, show me what kind of shitshow you brought to the board.'
  ],
  'big blunder': [
   'What the actual fuck was that? Your king just filed for divorce.',
   'That was so fucking shit the undo button’s pretending it never met you.',
   'You absolute dickhead, even my spare pawns are laughing.'
  ],
  blunder: [
   'You just gifted me the position, you absolute fucking muppet.',
   'That was a load of bollocks. Try looking at both halves of the board next time.',
   'You played that like a wanker trying to pay for a pint with a bishop.'
  ],
  'good move': [
   'Fuck me, that was actually clever. What the hell have you been doing until now?',
   'You jammy cunt, that was genuinely a good move.',
   'Bollocks. I’d call it luck, but even I know you saw that one.'
  ],
  move: [
   'A perfectly normal move. Even your fuck-ups have a lunch break, apparently.',
   'Bollocks, you’ve made a normal move. Now I have to play actual chess.',
   'Well, you didn’t shit the bed. Do you want a fucking medal?'
  ],
  win: [
   'Checkmate, you daft prick. Your king’s been a fucking passenger since move six.',
   'Good game, you magnificent wanker. That king of yours was ornamental.',
   'Checkmate. Fuck me, I’ve had tougher games against the terms and conditions.'
  ],
  loss: [
   'You jammy little shit. That was a proper checkmate.',
   'Well, fuck. You’ve made my entire back rank look like a row of dickheads.',
   'Bollocks. Fine, you played that better than me. Enjoy it, you smug prick.'
  ],
  draw: [
   'A fucking draw. We spent all that time to find out we’re both dickheads.',
   'Well, shit. Neither of us gets to brag about that one.',
   'A draw. All that smug bollocks and neither of us could finish the job.'
  ]
 };
 function prompt(id,event,offensive=false,previous='',move='') {
  const instruction='You are my chess opponent, '+(voices[id]||'a witty rival')+'. '
   +(move?'I just played '+move+'. ':'')+tasks[event]+' Say one short line directly to me. '
   +(offensive?'Use filthy British pub banter about the chess. Swear bluntly with words like fuck, shit, or cunt. Make it a sharp, crude joke about my play and keep it non-threatening.':'Keep it clean and playful.')
   +(previous?' Your last line was "'+previous+'". Say something different.':'');
  return '<bos><start_of_turn>user\n'+instruction+'<end_of_turn>\n<start_of_turn>model\n';
 }
 function resultPrompt(id,event,offensive,closingMove,attempt,prefix='') {
  const outcome = {
   win: 'You just checkmated me and won. I lost.',
   loss: 'I just checkmated you and won. You lost.',
   draw: 'Our chess game ended in a draw. Neither of us won.'
  }[event];
  const setup = 'You are my chess opponent, '+(voices[id]||'a witty rival')+'. '+outcome
   +(closingMove ? ' The last move was '+closingMove+'.' : '');
  const request = attempt ? 'Give me a short sarcastic one-liner about that result.' :
   'Roast me about that finished game in one short line spoken directly to me.';
  const tone = offensive ? 'Use a blunt swear word and a crude chess insult.' :
   'Use witty chess banter without swearing.';
  return '<bos><start_of_turn>user\n'+setup+' '+request+' '+tone
   +' The game is over. Just say the joke.<end_of_turn>\n<start_of_turn>model\n'+prefix;
 }
 function resultLine(text,event,offensive) {
  const value = line(text, '', offensive);
  if (/^(?:i[’']m sorry|i apologize|sure[,!.]|here[’']s (?:a|my)|as an ai)\b/i.test(value)) return '';
  if (/\b(?:your move|my move|make your move|tap a piece|keep playing|help you win|try another move|play again)\b/i.test(value)) return '';
  if (event==='win' && /\b(?:you won|you win|you beat me|i lost|you checkmated me)\b/i.test(value)) return '';
  if (event==='loss' && /\b(?:i won|i win|i beat you|you lost|i checkmated you)\b/i.test(value)) return '';
  if (event==='draw' && /\b(?:you won|you lost|i won|i lost|i win|you win)\b/i.test(value)) return '';
  return value;
 }
 function fallback(event,move,offensive=false,previous='') {
  if (offensive) {
   const prefix = move ? move+'? ' : '';
   const choices = offensiveLines[event].map(reply=>prefix+reply).filter(reply=>reply!==previous);
   return choices[Math.floor(Math.random()*choices.length)] || prefix+offensiveLines[event][0];
  }
  switch (event) {
   case 'big blunder': return move+'? Even my pawns saw that coming.';
   case 'blunder': return move+'? You’re making my job easy.';
   case 'good move': return move+' was good. There, I said it.';
   case 'move': return move+'? Let’s see where that gets you.';
   case 'forced loss': return 'Checkmate is forced from this position.';
   case 'forced move': return move+' is the only legal move.';
   case 'win': return 'Good game. I’ll try to look surprised.';
   case 'loss': return 'Fine, you got me. Good game.';
   case 'draw': return 'A draw. We’ll have to settle this another time.';
   default: return 'Your move. Give me something to worry about.';
  }
 }
 function line(text,previous='',offensive=false) {
  const value=text.split(/\r?\n/).map(s=>s.replace(/^[“"\s]+|[”"\s]+$/g,'').trim()).find(s=>s&&s.length<=240&&!/[<>]/.test(s)
   && s.toLowerCase()!==previous.toLowerCase() && strongLanguage.test(s)===offensive)||'';
  return value;
 }
 return {classify,prompt,line,fallback,resultPrompt,resultLine};
})();
