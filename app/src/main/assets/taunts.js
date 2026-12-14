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
 // Worked examples for the dialogue model: Stockfish's facts about a move, then a reply in
 // the wanted style. A tiny model copies the shape of examples far more reliably than it
 // follows instructions. [facts, clean reply, offensive reply]
 const demos = {
  bad: [
   ['I played queen to g5 (Qg5). My move was a big blunder. It left my queen hanging and you took it with Nxg5.','Free queen? Don’t mind if I do.','A free fucking queen? Cheers, mate.'],
   ['I played pawn to g4 (g4). My move was a big blunder. It lets you checkmate me in 1 move.','Mate in one. You walked right into that.','Mate in one, you absolute plank.'],
   ['I played bishop to e2 (Be2). My move was a mistake. Better was Qe2.','Should’ve played Qe2. Too late now.','Qe2 was right there, you muppet.'],
   ['I played knight to d4 (Nd4). My move was a mistake. It left my knight hanging to Nxd4, but you missed it.','You hung a knight and I missed it. Lucky.','Shit, I missed your hanging knight. Lucky sod.']
  ],
  good: [
   ['I played knight takes queen on g5 (Nxg5). My move was the best move on the board. It wins your queen.','Ugh, there goes my queen. Well spotted.','Fuck, there goes my queen. Well spotted.'],
   ['I played bishop to b5 (Bb5). My move was the best move on the board.','Fine, best move. Don’t let it go to your head.','Bollocks, that was the best move. Smug git.'],
   ['I played rook takes bishop on e7 (Rxe7). My move was the best move on the board. It wins your bishop.','My poor bishop. You didn’t have to be so rude.','My fucking bishop! You thieving sod.']
  ],
  neutral: [
   ['I played pawn to a3 (a3). My move was okay, nothing special.','a3? Bold plan, doing nothing.','a3? Fucking riveting stuff.'],
   ['I played rook to f1 (Rf1). My move was a solid move.','A rook shuffle. Gripping chess, this.','Rook shuffle. Proper shite telly, this.'],
   ['I played knight to c3 (Nc3). My move was a solid move.','Knight to c3. Textbook. Yawn.','Knight to c3. Textbook and bloody boring.']
  ],
  greeting: [
   ['We are starting a game of chess.','Go on then, impress me.','Right, let’s fucking have it.'],
   ['We are starting a game of chess.','I hope you brought snacks. This’ll be quick.','Get your coat, this won’t take long.']
  ]
 };
 const swearing = /\b(?:fuck\w*|shit\w*|shite|bollocks|bloody|arse\w*|bastard\w*|twat\w*|wank\w*|dickhead\w*|prick\w*|bugger\w*|piss\w*|crap\w*|cunt\w*)\b/i;
 const praise = /\b(?:great|brilliant|excellent|nice|good move|well played|clever|genius|impressive|smart|strong|fair play|beautiful|masterful|solid|sharp|bravo|well done|good one)\b/i;
 const scorn = /\b(?:blunder\w*|mistake|terrible|awful|bad|giveaway|gift|hang\w*|hung|throw\w*|threw|disaster|oops|ouch|free|easy|plank|muppet|shit\w*|rubbish|pathetic|weak|wrong|thanks|cheers|ta|idiot\w*|disgrace\w*|delusion\w*|mediocr\w*|useless|clueless|embarrass\w*)\b/i;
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
 // Which set of examples fits: a blunder, a genuinely strong move, an ordinary move, or the greeting.
 function group(event,facts) {
  if (event==='greeting' || !facts) return 'greeting';
  if (event==='blunder' || event==='big blunder') return 'bad';
  if (event==='good move' && (facts.topChoice || facts.wins)) return 'good';
  return 'neutral';
 }
 // The dialogue prompt: two worked examples, then this move's facts from Stockfish.
 // factsText comes from insight.promptFacts. Returns the prompt and the example replies
 // (so the reply can be checked for copying). The model's turn opens with a quote mark,
 // which makes it answer with the line itself and close the quote when done.
 function prompt(id,event,offensive,move,facts,factsText,seed=0) {
  const set = group(event,facts), pool = demos[set], column = offensive ? 2 : 1;
  const chosen = [pool[seed%pool.length], pool[(seed+1)%pool.length]].filter((d,i,all)=>all.indexOf(d)===i);
  const style = offensive ? ' You swear constantly, British pub banter.' : ' Keep it clean.';
  const intro = 'You are my chess opponent, '+(voices[id]||'a witty rival')+', trash-talking me during our game.'
   +style+' Reply with one short line about what happened.\n';
  const situation = set==='greeting' ? 'We are starting a game of chess.'
   : 'I played '+move.detail+' ('+move.san+'). '+factsText.replace('My move was a strong move.','My move was a solid move.');
  let text = '<bos>';
  chosen.forEach((demo,i)=>{
   text += '<start_of_turn>user\n'+(i===0?intro:'')+demo[0]+'<end_of_turn>\n<start_of_turn>model\n"'+demo[column]+'"<end_of_turn>\n';
  });
  text += '<start_of_turn>user\n'+(chosen.length?'':intro)+situation+'<end_of_turn>\n<start_of_turn>model\n"';
  return {text, examples:pool.map(demo=>demo[column])};
 }
 const pieceWord = /\b(pawn|knight|bishop|rook|queen|king)s?\b/gi;
 const squareOrMove = /\b(?:[kqrbn]?[a-h]?[1-8]?x?[a-h][1-8])\b/g; // matched against the lowercased line
 const filler = /^(?:a|the|to|takes|took|on|pawns?|knights?|bishops?|rooks?|queens?|kings?|[a-h][1-8]|[kqrbn]?[a-h]?x?[a-h][1-8])$/;
 // Chooses the best line from the model's reply, or '' if nothing in it is usable.
 // Only hard failures are rejected: gibberish, refusals, echoes of the prompt, copies of
 // the examples or of recent lines, swearing in clean mode, mentions of pieces or squares
 // that weren't involved, and praise for a blunder (or scorn for a strong move). Everything
 // else is scored, preferring lines that name the move and that fit the chosen tone.
 // ctx: {recent, offensive, event, move (moveDetails), facts, reply (verbose move), examples}
 function pick(text,ctx) {
  const {recent=[],offensive=false,event,move,facts=null,reply=null,examples=[]} = ctx;
  const pieces = new Set(['king',...(move?.anchors||[]),facts?.loses?.piece,facts?.wins?.piece].filter(Boolean));
  const squares = [move?.from,move?.to,move?.san,facts?.bestSan,facts?.loses?.san,facts?.wins?.san,reply?.san]
   .filter(Boolean).map(s=>s.replace(/[+#]/g,'').toLowerCase());
  const copied = examples.map(normalize);
  const sentences = text.split('"')[0].split(/(?<=[.!?])\s+/).map(s=>s.replace(/\*+/g,'').trim()).filter(Boolean);
  let best = null;
  for (let n=1; n<=sentences.length; n++) {
   const line = sentences.slice(0,n).join(' '), key = normalize(line), words = line.split(/\s+/).length;
   if (!/\p{L}{2}/u.test(line) || words<3 || words>16 || line.length>110 || /[<>()]/.test(line)) continue;
   if (/\b(?:as an ai|i can[’']?t|i cannot|i[’']m sorry|apolog\w*|here[’']s|here is|sure[,!]|facts?|example|reply|nothing special)\b/i.test(line)) continue;
   if (/^(?:i played|i moved|my move|your move was)\b/i.test(line)) continue;
   if (wasSaid(line,recent) || copied.some(c=>c.includes(key) || key.includes(c))) continue;
   if (!offensive && swearing.test(line)) continue;
   const bad = event==='blunder' || event==='big blunder';
   if (bad && praise.test(line) && !scorn.test(line)) continue;
   if (group(event,facts)==='good' && scorn.test(line) && !praise.test(line)) continue;
   if ([...line.matchAll(pieceWord)].some(m=>!pieces.has(m[1].toLowerCase()))) continue;
   if ([...line.toLowerCase().matchAll(squareOrMove)].some(m=>!squares.some(s=>s===m[0].toLowerCase() || s.endsWith(m[0].toLowerCase())))) continue;
   if (key.split(' ').filter(w=>!filler.test(w)).length<2) continue;
   let score = 10-Math.max(0,words-12)*2;
   if (move && mentionsMove(line,move)) score += 3;
   if (offensive && swearing.test(line)) score += 3;
   if (/^(?:alright|okay|ah|well|right|so|oh)\b/i.test(line)) score -= 2;
   if (wasSaid(line,recent,true)) score -= 4;
   if (recent.slice(-4).some(r=>opening(r)===opening(line))) score -= 3; // same first two words as a recent line
   if (!best || score>best.score) best = {line,score};
  }
  return best?.line || '';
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
  const value = firstLine(prefix+generated, recent, offensive);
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
 const opening = text => normalize(text).split(' ').slice(0,2).join(' ');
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
 // First short sentence of a game-end reply that isn't a repeat (and has no swearing in clean mode).
 function firstLine(text,recent=[],offensive=false) {
  return text.split(/\r?\n|(?<=[.!?])\s+/)
   .map(part=>part.replace(/^[“"\s]+|[”"\s]+$/g,'').trim())
   .find(part=>part && fitsDialogue(part) && !/[<>]/.test(part)
    && (offensive || !swearing.test(part)) && !wasSaid(part,recent)) || '';
 }
 return {classify,moveDetails,prompt,pick,fallback,resultPrefix,resultPrompt,resultLine};
})();
