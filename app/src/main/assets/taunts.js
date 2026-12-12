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
 const pieceNames = {p:'pawn',n:'knight',b:'bishop',r:'rook',q:'queen',k:'king'};
 function moveDetails(move) {
  if (!move) return null;
  const {from,to,san,flags} = move;
  const piece = pieceNames[move.piece];
  const captured = pieceNames[move.captured];
  const promoted = pieceNames[move.promotion];
  const castle = flags.includes('k') ? 'kingside' : flags.includes('q') ? 'queenside' : '';
  const check = san.endsWith('#') ? 'checkmate' : san.endsWith('+') ? 'check' : '';
  const action = castle ? 'king castles '+castle
   : captured ? piece+' takes '+captured+' on '+to
   : piece+' to '+to;
  const detail = action+(flags.includes('e')?' en passant':'')+(promoted?', promotes to '+promoted:'')+(check?', '+check:'');
  const anchors = [piece,captured,promoted,to,san,castle,check].filter(Boolean);
  const short = castle ? castle+' castle'
   : promoted ? promoted+' promotion on '+to
   : captured ? piece+' takes '+captured
   : piece+' to '+to;
  return {detail,short,from,to,san,anchors};
 }
 const moveReactions = {
  'big blunder': [
   ['That’s a giveaway','Even my clock winced','That one’s going in the scrapbook','Ouch, that stings','I wasn’t expecting a freebie'],
   ['A fucking giveaway','Even my clock thought that was shit','What a spectacular fuck-up','That went to shit fast','Fuck me, what a gift']
  ],
  blunder: [
   ['I’ll take that','You’ve made my job easier','That’s one for the undo button','You’ve traded away the good bit','I like my chances now'],
   ['That’s a load of bollocks','You’ve made my fucking job easy','Even the board thinks that was shit','Well, that turned to bollocks','That gave me a fucking opening']
  ],
  'good move': [
   ['Fair play','That was sharp','I’ll give you that one','You’ve made me work for it','That’ll keep me busy'],
   ['That was fucking sharp','Bollocks, you spotted it','Fuck me, that was clever','Well, shit, that caught me out','Fair play, you jammy cunt']
  ],
  move: [
   ['I see what you’re trying','Interesting choice','Let’s see where that goes','You’re keeping me guessing','That gives me something to think about'],
   ['Let’s see where that shit goes','Bollocks, I’ll have to think now','You’ve got my fucking attention','I’m not falling for that shit','Let’s have a proper fucking look']
  ]
 };
 const positionReactions = {
  greeting: [
   ['Your move','Show me what you’ve got','Fancy your chances?','Let’s see your opening','I’ll be watching the clock'],
   ['Your move, you magnificent dickhead','Show me your opening shitshow','Let’s see what you’ve fucking got','Go on, you jammy little shit']
  ],
  'forced loss': [
   ['Checkmate is forced from here'],
   ['Well, shit. Checkmate is forced from here']
  ],
  'forced move': [
   ['That’s your only legal move'],
   ['You’ve got one fucking move']
  ]
 };
 function prompt(id,event,offensive=false,recent=[],move=null,request=0) {
  const previous = recent.slice(-2).join(' / ');
  const angles = ['the piece involved','where it landed','the move’s main effect'];
  const instruction = 'You are my chess opponent, '+(voices[id]||'a witty rival')+'. '
   +(move?'My move: '+move.detail+' ('+move.san+'). Mention '+angles[request%angles.length]+'. ':'')
   +tasks[event]+' Say one sentence of at most 12 words. '
   +(offensive?'Use blunt British pub profanity. Roast the move.':'Keep it clean and playful.')
   +(previous?' Avoid repeating: '+previous:'');
  return '<bos><start_of_turn>user\n'+instruction+'<end_of_turn>\n<start_of_turn>model\n';
 }
 function resultPrefix(event,offensive,attempt) {
  if (!attempt) return '';
  return {
   win: offensive ? 'Your king was fucking ' : 'Your king was ',
   loss: offensive ? 'Even my fucking king ' : 'Even my king ',
   draw: offensive ? 'That fucking draw ' : 'That draw '
  }[event];
 }
 function resultPrompt(id,event,offensive,closingMove,attempt,prefix) {
  const outcome = {
   win: 'I won our chess game by checkmate.',
   loss: 'I lost our chess game by checkmate.',
   draw: 'Our chess game ended in a draw.'
  }[event];
  let instruction;
  if (attempt) {
   instruction = 'I am a sarcastic chess player. '+outcome
    +(attempt === 1 ? ' Finish this insult in at most 12 words total.' :
      ' Finish this chess joke in at most 12 words total: '+prefix.trim());
  } else {
   const voice = voices[id]||'a witty rival';
   const position = closingMove ? ' The final move: '+closingMove.detail+' ('+closingMove.san+').' : '';
   const tone = offensive ? ' Use a blunt swear word.' : ' Keep it clean.';
   instruction = 'You are '+voice+' talking to your opponent after a chess game. '+outcome
    +position+' Give one chess roast in at most 12 words.'+tone+' Say only the roast.';
  }
  return '<bos><start_of_turn>user\n'+instruction+'<end_of_turn>\n<start_of_turn>model\n'+prefix.trimEnd();
 }
 function resultLine(text,event,offensive,prefix,recent=[]) {
  const raw = text.trim().replace(/^[“"\s]+|[”"\s]+$/g,'').replace(/\*{1,2}/g,'');
  const generated = raw.replace(/^(?:(?:all right|alright|okay|ah|well)[.!,:]\s*)+/i,'');
  if (prefix && raw!==generated) return '';
  if (!/^[\p{L}]/u.test(generated) || !/\p{L}{2}/u.test(generated)) return '';
  if (/^(?:(?:okay|alright|ah|well|so)[.!,:\s]+){0,3}(?:i[’']m sorry|i apologize|sure[,!.]|here[’']s|as an ai|a playful quip|let[’']s hear)/i.test(generated)) return '';
  const value = line(prefix+generated, recent, offensive);
  if (value.length < 15 || /^(?:alright|okay)[.!?]?$/i.test(value)) return '';
  if (/\b(?:your move|my move|make your move|tap a piece|keep playing|help you win|try another move|play again|ready for a bit|willing to play)\b/i.test(value)) return '';
  if (event==='win' && /\b(?:you won(?![’']t)|you win|you beat me|i lost|you checkmated me)\b/i.test(value)) return '';
  if (event==='loss' && /\b(?:i won(?![’']t)|i win|i beat you|you lost|i checkmated you)\b/i.test(value)) return '';
  if (event==='draw' && /\b(?:you won(?![’']t)|you lost|i won(?![’']t)|i lost|i win|you win)\b/i.test(value)) return '';
  return value;
 }
 function fallback(event,move,offensive=false,recent=[]) {
  const reactions = (move && moveReactions[event] || positionReactions[event])[Number(offensive)];
  const details = move ? [move.detail, move.short, move.san+' ('+move.from+' to '+move.to+')'] : [];
  const sentence = reaction => /[.!?]$/.test(reaction) ? reaction : reaction+'.';
  const candidates = reactions.flatMap(reaction => {
   const line = sentence(reaction);
   if (!move) return [{line, reaction}];
   const subject = details.find(detail=>fitsDialogue(detail+'? '+line));
   return subject ? [{line:subject[0].toUpperCase()+subject.slice(1)+'? '+line, reaction}] : [];
  }).filter(({line})=>!wasSaid(line,recent));
  const recentReactions = recent.slice(-6).map(normalize);
  const fresher = candidates.filter(({reaction})=>!recentReactions.some(line=>line.endsWith(normalize(reaction))));
  const choices = fresher.length ? fresher : candidates;
  return choices[Math.floor(Math.random()*choices.length)]?.line || '';
 }
 function fitsDialogue(text) {
  return text.length<=84 && text.split(/\s+/).length<=12;
 }
 function normalize(text) {
  return text.toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim()
   .replace(/^(?:(?:alright|okay|well|so) )+/,'');
 }
 function template(text) {
  return normalize(text).replace(/\b(?:[a-h][1-8]|pawn|knight|bishop|rook|queen|king)s?\b/g,'#');
 }
 function wasSaid(text,recent,ignorePiece=false) {
  const key = normalize(text);
  if (!key) return true;
  return recent.some(previous=>normalize(previous)===key
   || ignorePiece && template(previous)===template(text));
 }
 function mentionsMove(text,move) {
  const words = new Set(normalize(text).split(' '));
  return move.anchors.some(anchor=>{
   const key = normalize(anchor);
   return words.has(key) || words.has(key+'s');
  });
 }
 function line(text,recent=[],offensive=false,move=null) {
  return text.split(/\r?\n|(?<=[.!?])\s+/)
   .map(part=>part.replace(/^[“"\s]+|[”"\s]+$/g,'').trim())
   .find(part=>part && fitsDialogue(part) && !/[<>]/.test(part)
    && strongLanguage.test(part)===offensive && !wasSaid(part,recent,!!move)
    && (!move || mentionsMove(part,move))) || '';
 }
 return {classify,moveDetails,prompt,line,fallback,resultPrefix,resultPrompt,resultLine};
})();
