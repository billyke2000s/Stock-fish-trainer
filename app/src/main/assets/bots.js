'use strict';
// Player vs CPU opponents. Ratings are rough Lichess-style guides, not measured.
// engine 'maia': Maia-3 at the given Elo. randomRate = chance of a completely
// random legal move (makes Easy blunder like a first-week beginner).
// topP = how far down Maia's list of human moves it may sample (1 = anything a
// human at that level might play, lower = sticks to the likeliest moves).
const BOTS = [
    {id:'pip', level:'Easy', name:'Pip', face:'🐣', rating:'~250–400', blurb:'Just learned how the pieces move',
        engine:'maia', elo:600, randomRate:0.35, topP:1,
        hello:'Hi! I just learned how the horse moves!', win:'I won?! I didn’t know I could do that!', lose:'Well played! Can we go again?'},
    {id:'rosa', level:'Medium', name:'Rosa', face:'🌻', rating:'~900–1100', blurb:'Knows the basics, misses tactics',
        engine:'maia', elo:1100, randomRate:0.03, topP:0.95,
        hello:'I play at the park on Sundays. Your move!', win:'Got you that time!', lose:'Nicely done, I didn’t see that coming.'},
    {id:'viktor', level:'Hard', name:'Viktor', face:'🎩', rating:'~1600–1800', blurb:'Club player who punishes mistakes',
        engine:'maia', elo:1800, randomRate:0, topP:0.7,
        hello:'Good luck. You will need it.', win:'A tidy game. Study the middlegame.', lose:'Hmph. Well earned.'},
    {id:'stockfish', level:'Very hard', name:'Stockfish', face:'', rating:'Engine', blurb:'The full Stockfish engine',
        engine:'stockfish',
        hello:'Calculating…', win:'Checkmate.', lose:'Impressive. You beat the engine.'},
];
