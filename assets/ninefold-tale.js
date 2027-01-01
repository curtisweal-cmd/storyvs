// Curt's own adventure for D&D Mode (Talebound): Curtis and Demi in the Ninefold Expanse. Two heroes, one phone, turns taken.
// Curtis is Ashborn, the Heir of the Lowfire, measured with nothing. Demi is Blood and Dark, the Demon King's daughter.
// It borrows from Curt's own stories: the woodcutter who lifts what won't lift, the mage who charged one coin, one loaf, the wyrm.
// Same shape and rules as dungeon-tale.js. scripts/check-dungeon-tale.mjs walks every path of both.
(()=>{
const MIGHT=0,AGILITY=1,WITS=2,WILL=3,CHARM=4;
const nodes={

// ---- The measuring at dawn
dawn:{fell:'wokecell',fx:{place:'The measuring ring at Cinderwell',quest:'Get through the measuring at dawn'},
text:`Cinderwell, on the Ashline. It hasn’t rained in eleven weeks, and the well in the square is dry.

At dawn they measure the grown children. The reader puts two fingers to Curtis’s head and waits for the fire in him to answer.

Nothing answers.

“Lowfire,” she says. The old word. The one the registry keeps for things that get burned.

Eighty people don’t look at him. In the crowd, a girl in a red hood flinches as if she was the one who got the word.`,
choices:[
 {t:'Curtis: Keep your palms up. Ask to be read again.',stat:WILL,risk:1,to:'reread',say:{
  great:'You don’t lower your hands. The reader sighs, and steps back to you, and the whole ring holds its breath.',good:'“Again,” you say. The reader frowns, but she comes back.',
  cost:'“Again,” you say. Someone laughs. You keep your hands up anyway, and your face burns.',bad:'Your voice cracks on the word. The laugh goes all the way round the ring. The reader comes back, mostly to make it stop.'}},
 {t:'Demi: Push through the crowd and take his hand.',to:'meet'},
 {t:'Curtis: Walk off the ring. Don’t let them watch you go.',to:'meet',say:{good:'You get three steps. Then a girl in a red hood is in front of you, and she has hold of your hand.'}}]},

reread:{fell:'wokecell',
text:`The reader tries again. Her fingers are cold. Her face does nothing, which is itself an answer.

Then a hand slips into yours. A girl in a red hood, out of the crowd, who has no business on the ring at all.

“Try now,” she tells the reader.

The reader opens her mouth to send her off, and the ground under the three of them goes warm.`,
choices:[
 {t:'Curtis: Hold on to her hand.',to:'meet'},
 {t:'Demi: Tell the reader to keep her fingers where they are.',to:'meet',say:{good:'The reader does as she’s told. She looks as if she isn’t sure why.'}}]},

meet:{fell:'wokecell',fx:{mark:true,quest:'Get Demi out of Cinderwell before the Red Ledger takes her',fact:'When Curtis and Demi hold hands, the Lowfire in him wakes'},
text:`The measuring stone cracks down the middle. A thread of flame comes up through the crack and curls round your two hands like a cat.

“That isn’t a reading,” the reader whispers. “That’s a waking.”

The girl’s hood has slipped. Her eyes are dark all the way across, like a shut door, and she looks as frightened as he does.

“I’m Demi,” she says. “Don’t let go yet. They’re here for me.”

At the edge of the ring, two men in red coats open a ledger.`,
choices:[
 {t:'Demi: Pull your hood up and lead him into the well market.',to:'market'},
 {t:'Curtis: Stand in front of her. Face the red coats.',to:'collect'},
 {t:'Both: Duck out through the lower tunnel, where the warm rock is.',stat:AGILITY,risk:1,to:{good:'tunnel',bad:'collect'},say:{
  great:'You know every step of the lower tunnel. You’re gone before the ledger is open.',good:'Down the ladder, hand in hand. Nobody follows.',
  cost:'You make the ladder. Demi leaves half her hood on a nail.',bad:'The ladder is blocked by a cart of warm rock. The red coats are already behind you.'}}]},

// ---- The Red Ledger
collect:{fell:'wokecell',fx:{place:'The edge of the measuring ring'},
text:`The red coats are polite. That is the worst thing about them.

“Demi, daughter of the Demon King,” says the one with the ledger. He has ink on every finger. “Your father’s account is overdue. The Red Ledger has bought the debt. You are the payment.”

“I’m not my father,” says Demi.

“No,” he agrees. “You’re cheaper.” He looks at Curtis. “And you are a Lowfire. Step aside. Nobody will miss you.”`,
choices:[
 {t:'Demi: Tell him his ledger has a mistake in it.',stat:CHARM,risk:1,to:{good:'slipped',bad:'fight1'},say:{
  great:'He checks. He checks again. While he checks, you are both across the square.',good:'He frowns at the page. It’s enough. You’re in the crowd before he looks up.',
  cost:'He frowns at the page, and you slip away. He writes your face in the margin first.',bad:'“There are no mistakes in it,” he says, and closes it on your fingers.'}},
 {t:'Curtis: Step in front of her and say nobody is paying anything today.',to:'fight1',say:{good:'“Oh,” says the ink-fingered one. “A volunteer.”'}},
 {t:'Demi: Let the dark in your blood show in your eyes.',stat:WILL,risk:1,to:{good:'slipped',bad:'fight1'},say:{
  great:'The dark comes up in you like a tide. The red coats remember somewhere else they ought to be.',good:'They step back. Just one step. One step is a door, and you go through it.',
  cost:'They step back, and you go. The dark leaves you cold and shaking for an hour.',bad:'The dark comes, and it keeps coming. The red coats smile. This is what they came to buy.'}}]},

fight1:{fell:'wokecell',fx:{foes:[{name:'the ink-fingered collector',strength:1},{name:'the quiet collector',strength:1}]},
text:`The quiet one moves first. He has a short red rod, and he swings it like a man who has done this in a lot of squares.

Around the ring, people step back to give them room. Nobody steps in.

Curtis has never been in a fight. Demi has been in too many. She finds his hand, just for a heartbeat, and the warmth comes up through it again.

“Stay close,” she says. “You’re warmer when you’re close.”`,
round:{
 great:['Curtis catches {foe} with a woodcutter’s swing, low and sideways, and he folds like a felled pine.','Demi steps into the dark and out of it behind {foe}, and he never sees her.','Flame runs down Curtis’s arm and out through his fist. It surprises everyone, {foe} most of all.'],
 good:['A solid blow sends {foe} staggering into a water barrel, which is empty, like everything here.','Demi says a word in her father’s tongue, and {foe} goes stiff and grey.','Curtis gets both hands on {foe} and throws him at the ledger stand.'],
 cost:['You get through to {foe}, and the red rod gets through to you.','You drive {foe} back, and pay for it with a split lip.','Demi’s dark takes {foe} off his feet, and takes the warmth out of her fingers too.'],
 bad:['The red rod cracks across your knuckles, and {foe} is still standing.','You swing and miss, and the dust of the square is suddenly very close.','You learn the hard way that {foe} is quicker than he looks.']},
choices:[
 {t:'Curtis: Swing like a woodcutter.',act:'strike',stat:MIGHT,risk:1,to:'won1'},
 {t:'Demi: Step through the dark and come up behind him.',act:'strike',stat:AGILITY,risk:1,to:'won1'},
 {t:'Demi: Speak a word your father taught you.',act:'strike',stat:WILL,risk:1,to:'won1'},
 {t:'Both: Run for the well market and lose them in the crowd.',act:'flee',stat:WITS,risk:1,to:'slipped',say:{
  great:'You leave them arguing with a goat seller. You’re gone.',good:'You’re into the crowd and out the other side.',
  cost:'You get away. Curtis takes one last crack of the rod across the shoulders.',bad:'A cart, a goat and a very angry old woman, in that order. The collectors are right behind you.'}}]},

won1:{fx:{mark:true,heal:2,gain:['a torn page of the Red Ledger'],fact:'The collectors at the measuring ring melted into red ink on the stones'},
text:`Two red coats lie on the stones. Then they don’t. They run like wet paint into the cracks and are gone, and all that’s left is a torn page.

Demi picks it up. Her name is on it, in red. So is a number she won’t let Curtis see.

“They’ll send more,” she says. “They always send more.”

Curtis looks at his hands. They are black with soot to the wrist, as if he had been working the warm rock all day.`,
choices:[
 {t:'Curtis: Ask her what the number is.',to:'market',say:{good:'“Later,” she says. “Food first. I haven’t eaten in two days.”'}},
 {t:'Demi: Thank him. Properly. Then find food.',to:'market',say:{good:'“Nobody’s ever stood in front of me before,” she says. She says it to the ground.'}}]},

slipped:{fell:'wokecell',fx:{place:'The well market',mark:true,heal:1,fact:'The red coats are still in Cinderwell, searching the market stall by stall'},
text:`You lose them between a goat pen and a man selling empty jars.

You can still see the red coats across the square, going stall to stall, writing things down. They aren’t hurrying. Waiting is most of their job.

Demi lets go of Curtis’s hand for the first time. The warmth goes out of him like a lamp.

She notices. “Oh,” she says, and takes it back.`,
choices:[
 {t:'Curtis: Look around the market.',to:'market'},
 {t:'Demi: Take him up onto the rooftops, where the red coats never look.',stat:AGILITY,risk:1,to:{good:'rooftops',bad:'market'},say:{
  great:'Up a drainpipe, over a wall, and onto the warm tiles. You make it look easy. He doesn’t.',good:'You get him up, one handhold at a time.',
  cost:'You get him up. He leaves a shoe in a gutter.',bad:'The drainpipe comes off the wall. You both land in the market, in front of everybody.'}},
 {t:'Demi: Ask him why the fire only comes when you touch him.',to:'market',say:{good:'“I don’t know,” he says. “It never came before you.” She goes quiet, and doesn’t let go.'}}]},

tunnel:{fell:'wokecell',fx:{place:'The lower tunnel',gain:['an old woodcutter’s axe']},
text:`The lower tunnel is where Curtis works. Warm rock, black walls, a ladder with thirty rungs.

Behind the last cart, wrapped in sacking, is a woodcutter’s axe. His grandfather’s. The handle is worn to the shape of someone else’s hands.

“Grandfather used to say it lifts what won’t lift,” Curtis says. “He was usually drunk.”

Demi touches the blade. It warms. So does the dark in her eyes, just a little.`,
choices:[
 {t:'Curtis: Take the axe. Find the way up into the market.',to:'market'},
 {t:'Curtis: Shift the fallen rock that blocks the old shaft.',stat:MIGHT,risk:1,to:'market',say:{
  great:'You set your weight against it the way the tunnel taught you, and it moves like it wanted to.',good:'It moves. Slowly, but it moves, and there’s daylight above.',
  cost:'It moves, and takes the skin off your palms with it.',bad:'The rock moves back. Onto your foot. Demi helps you up the shaft, limping.'}}]},

// ---- The well market
market:{fell:'wokecell',fx:{place:'The well market',quest:'Find out what is drinking the Cinderwell dry'},
text:`The market is mostly empty jars.

On one side, a mage in a fur-lined cloak sells water from a tin cup. One coin a cup, no more, no less. The queue goes round the square twice.

On the other, a baker sells bread. One loaf each, and today there is only one loaf left.

In the middle, the dry well breathes. It breathes out warm, slow and steady, like something very large asleep.`,
choices:[
 {t:'Curtis: Pay the mage his one coin and ask what he knows.',to:'mage'},
 {t:'Demi: Buy the last loaf and split it.',to:'baker'},
 {t:'Both: Sit in the shade of the well for a moment. Talk.',to:'rest'},
 {t:'Both: Lean over the well and look down.',stat:WITS,risk:1,to:'well',say:{
  great:'A long way down, something turns over in its sleep. You see the gleam of red iron round it, and go straight for the rope.',good:'Dark, and then darker, and then a gleam of red iron. You find the rope.',
  cost:'You lean too far. Curtis catches Demi by the belt. You go down the rope together, rather faster than planned.',bad:'The well breathes out, hot as an oven. You both lose your eyebrows a little, and go down anyway.'}}]},

mage:{fell:'wokecell',fx:{fact:'The mage in the fur cloak says Lowfire is the old word for a fire that has not been lit yet'},
text:`The mage takes the coin and bites it.

“I’m called Kurtwell,” he says. “People call me other things. Something under that well is drinking the spring. It’s chained there. Somebody wants this town thirsty enough to sell itself.”

He looks at Curtis’s sooty hands, and at Demi’s fingers round them.

“Lowfire,” he says. “They told you it means burned out. It doesn’t. It means not lit yet.”`,
choices:[
 {t:'Curtis: Ask him to show you how to light it.',to:'lesson'},
 {t:'Demi: Ask who chained the thing under the well.',stat:CHARM,risk:1,to:'well',say:{
  great:'“Red coats,” he says, “with a ledger.” He gives you a second cup of water free, which he never does.',good:'“Red coats,” he says. Demi’s face closes like a door.',
  cost:'“Red coats,” he says, and charges you another coin for the answer.',bad:'He shrugs and turns to the next in the queue. You go and look for yourselves.'}},
 {t:'Both: Thank him and go down the well.',to:'well'}]},

lesson:{fell:'wokecell',fx:{mark:true,fact:'Curtis can call a small flame into his palm when Demi is beside him'},
text:`Kurtwell sits them on the edge of the well.

“Fire needs something to burn,” he says. “Yours has never had anything. Now it has her.” He nods at Demi. “Don’t look so worried. It doesn’t burn what it loves.”

Curtis holds out his free hand. Demi holds the other.

“Breathe,” says Kurtwell. “Then stop being sensible.”`,
choices:[
 {t:'Curtis: Call the fire into your open hand.',stat:WILL,risk:1,to:'well',say:{
  great:'A flame sits up in your palm like it has been waiting its whole life to be asked. Kurtwell claps, once.',good:'A small flame, no bigger than a candle. It’s yours. You could cry.',
  cost:'A flame comes, and so does a blister. Kurtwell says that’s normal. He says it too quickly.',bad:'It comes all at once, and takes the sleeve off your shirt. Demi puts it out with her hands, laughing and frightened.'}},
 {t:'Demi: Lend him the warmth in your blood.',to:'well',say:{good:'You give it. It goes into him like water into sand, and a flame stands up in his palm. You’re dizzy. It’s worth it.'}}]},

baker:{fell:'wokecell',fx:{heal:2,fact:'Tilda the baker’s son Finn went down the dry well three days ago and did not come back'},
text:`The baker is called Tilda. She hands over the last loaf and won’t take the coin.

“Eat,” she says. “You look like my boy looked.”

Demi breaks it in half. It’s still warm. Curtis hasn’t had bread this good in a year.

Then Demi sees it, with the dark in her eyes: the shadow behind Tilda’s smile.

“Where is your boy?” she asks.

Tilda looks at the well.`,
choices:[
 {t:'Demi: Promise her you’ll bring him back.',to:'well',say:{good:'“Don’t promise,” says Tilda. “Just go.” She gives Curtis a rope.'}},
 {t:'Curtis: Ask her gently what happened.',stat:CHARM,risk:1,to:'well',say:{
  great:'“He heard it crying,” she says. “The thing down there. He always did feed strays.” She gives you her lantern.',good:'“He went down after a noise,” she says. “Three days.” She gives you a rope.',
  cost:'She tells you, and then she can’t stop crying. You go down the well with her grief on your back.',bad:'She can’t answer. She turns away. You take the rope from her stall and go.'}}]},

rest:{fx:{heal:1,fact:'Demi told Curtis her father sold her to the Red Ledger to pay his war debts'},
text:`You sit with your backs to the warm stone of the well.

“The number on the page,” Demi says at last. “It’s what my father owed. He paid it with me.” She picks at the hem of her hood. “A king sold his own daughter, and the Ledger said thank you.”

Curtis doesn’t say anything clever. He just doesn’t let go.

After a while she puts her head on his shoulder. “You’re very warm,” she says. “It’s annoying.”`,
choices:[
 {t:'Curtis: Tell her nobody is collecting her. Not while you’re here.',to:'mage',say:{good:'“You’re a Lowfire,” she says. “You’ve got nothing.” Then, quieter: “Thank you.” You go and find the mage.'}},
 {t:'Demi: Stand up. Go and look down the well.',to:'well'}]},

rooftops:{fx:{place:'The rooftops of Cinderwell',fact:'From the rooftops, Curtis and Demi saw the red coats carry rope and lanterns down the dry well'},
text:`Up here the tiles are hot and the town is small.

You can see the red coats in the square below. You can also see something they don’t want seen: two of them lowering rope and a lantern down the dry well, glancing about like boys stealing apples.

Demi lies flat on the tiles beside Curtis. The sun has turned her hair to copper.

“So that’s where the water went,” she says.`,
choices:[
 {t:'Both: Climb down and go see the mage selling water.',to:'mage'},
 {t:'Both: Wait for them to leave, then go down the well yourselves.',to:'well'}]},

// ---- Under the well
well:{fell:'wokedeep',fx:{place:'Under the Cinderwell',mark:true},
text:`The rope runs out long before the well does. You climb the rest, Curtis first, Demi above.

It gets warmer. Then hot. Then there’s light coming up from below, red and slow, like a banked fire.

At the bottom is a cave, and a buried spring, and something lying across the spring drinking it. Something long, with scales the colour of wet slate, and red iron chains round its neck.

It opens one eye.`,
choices:[
 {t:'Demi: Look at it with the dark in your eyes. See what it wants.',to:'boy'},
 {t:'Curtis: Keep between Demi and its head.',to:'lair'},
 {t:'Both: Creep round the edge of the cave.',stat:AGILITY,risk:1,to:{good:'boy',bad:'lair'},say:{
  great:'Not a stone moves. You find a small boot behind a rock, and a boy in it.',good:'You make it round the edge and find a boy hiding behind a rock.',
  cost:'You make it, with a wet foot and a shin full of bruises.',bad:'A stone moves. Then a lot of stones move. Someone by the chains turns round.'}}]},

boy:{fell:'wokedeep',fx:{join:['Finn, the baker’s boy'],fact:'The wyrm under Cinderwell is not wicked. The Red Ledger chained it there to drink the spring'},
text:`The boy is Finn. He is filthy and hungry and very cross.

“It isn’t bad,” he says at once. “It’s thirsty. They chained it so it can’t stop drinking. The red coats. They want the town to sell them everything for water.”

The wyrm’s eye moves from Finn to Demi, and stays there.

“It knows you,” Finn says. “It says you smell like the Demon King.”

“I get that a lot,” says Demi.`,
choices:[
 {t:'Demi: Give Finn the rest of the loaf.',to:'lair',say:{good:'He eats it in two bites. “My mum’s,” he says, with his mouth full.'}},
 {t:'Curtis: Tell Finn to stay behind you, whatever happens.',to:'lair'}]},

lair:{fell:'wokedeep',fx:{place:'The chained spring'},
text:`A woman steps out from behind the chains. Red coat, grey hair, a ledger bound in iron.

“Sister Vell,” she says. “Of the Red Ledger. And you must be the Demon King’s girl.” She smiles. “Your father’s bill is due. He sends his regards. He always does, when it’s someone else paying.”

She looks at Curtis. “And a Lowfire. How sweet. Nobody told him he isn’t supposed to matter.”`,
choices:[
 {t:'Demi: Tell her you are not your father, and you are not for sale.',stat:WILL,risk:2,to:{good:'chain',bad:'fight2'},say:{
  great:'Something in your voice makes the chains ring. Sister Vell takes a step back without meaning to.',good:'She laughs. But she doesn’t come closer.',
  cost:'She laughs. It hurts more than you want it to. But she doesn’t come closer.',bad:'“Everyone is for sale,” she says, and snaps her fingers.'}},
 {t:'Both: Ignore her. Talk to the wyrm.',stat:CHARM,risk:1,to:{good:'chain',bad:'fight2'},say:{
  great:'The wyrm listens. Then it shifts its tail, just slightly, between you and Sister Vell.',good:'The wyrm listens. Sister Vell does not like being ignored, and it shows.',
  cost:'The wyrm listens, and sneezes. The cave fills with steam. Nobody enjoys that.',bad:'The wyrm can’t hear you over the chains. Sister Vell can.'}},
 {t:'Curtis: Lift the axe and walk at her.',to:'fight2',say:{good:'“Oh good,” says Sister Vell. “I hate talking.”'}}]},

fight2:{fell:'wokedeep',fx:{foes:[{name:'Sister Vell',strength:2},{name:'the chain warden',strength:1}]},
text:`Sister Vell opens her ledger. The red iron chains lift off the floor like snakes.

The chain warden comes in from the side, a big man with a hook, and no interest in talking at all.

Behind you, the wyrm strains against the iron and can’t reach anyone.

Demi’s hand finds Curtis’s. The warmth comes up through both of them.

“Together,” she says. “Or not at all.”`,
round:{
 great:['The axe bites where {foe} is already breaking, exactly where Curtis knew it would.','Fire and dark come out of them together, and {foe} goes down as if the floor had opened.','Demi speaks, Curtis swings, and {foe} never decides which to watch.'],
 good:['Curtis drives {foe} back into the spring. The steam does the rest.','Demi’s dark wraps round {foe} like a wet cloak and holds.','A clean blow drops {foe} to one knee, and he doesn’t like it.'],
 cost:['You hurt {foe}, and a swinging chain hurts you back.','The blow lands, and {foe} lands one too. Your ribs will mention it for a week.','Demi’s dark holds {foe}, and the cold of it bites into her own hands.'],
 bad:['A chain takes your feet out, and {foe} laughs.','You swing at {foe} and hit the wall. The wall wins.','Somehow {foe} reads the move before you make it.']},
choices:[
 {t:'Curtis: Swing the old axe.',act:'strike',stat:MIGHT,risk:1,to:'won2'},
 {t:'Demi: Call the dark up out of your blood.',act:'strike',stat:WILL,risk:1,to:'won2'},
 {t:'Curtis: Look for where the enemy is already breaking, and hit there.',act:'strike',stat:WITS,risk:1,to:'won2'},
 {t:'Both: Dive behind the wyrm and make for the chains.',act:'flee',stat:AGILITY,risk:1,to:'chain',say:{
  great:'The wyrm lifts a wing and hides you. Sister Vell loses you in the steam.',good:'You get behind the wyrm. The fight can wait. The chains can’t.',
  cost:'You make it behind the wyrm, and a chain whips across your back on the way.',bad:'The wyrm moves the wrong way. You land in the spring, and they’re on you.'}}]},

won2:{fx:{mark:true,heal:2,gain:['the iron-bound ledger'],fact:'Sister Vell of the Red Ledger was beaten under Cinderwell, and her ledger was taken'},
text:`Sister Vell is on her knees in the spring. The chain warden is asleep against the wall, where he landed.

Her ledger lies open on the stones. Demi picks it up. Every page is a name, and every name is a price.

“Keep it,” says Sister Vell. She’s smiling, even now. “It won’t help. Lord Mortrane has the other copy. He always keeps the other copy.”

Then she’s red ink, running between the stones.`,
choices:[
 {t:'Both: Go to the wyrm and its chains.',to:'chain'},
 {t:'Demi: Tear your own page out of the ledger first.',to:'chain',say:{good:'It doesn’t tear. It’s written in blood. Your blood. You put the book away and go to the chains.'}}]},

// ---- The chains
chain:{fell:'wokedeep',fx:{mark:true,place:'The chained spring',quest:'Free the wyrm and give Cinderwell its water back'},
text:`Up close, the chains are warm. Red iron, the kind that only breaks for fire and blood at once.

The wyrm lowers its head until its eye is even with Curtis. It is tired. Very old, and very tired, and so thirsty it can’t stop.

“It’s asking,” says Demi quietly. “It isn’t ordering. It’s asking.”

Curtis has never been asked for anything important in his life.`,
choices:[
 {t:'Both: His fire, her blood, on the lock together.',stat:WILL,risk:2,to:'endfire',say:{
  great:'Fire and blood meet on the lock, and the red iron sighs and lets go, like an old man putting down a load.',good:'It burns. It bleeds. The lock gives.',
  cost:'The lock gives, and the fire runs back up Curtis’s arm, and Demi gives more blood than she meant to.',bad:'The lock gives, but the chains fight back on the way off. You are both thrown across the cave, still holding hands.'}},
 {t:'Curtis: Find where the chain is already breaking, and hit it.',stat:WITS,risk:1,to:{good:'endfire',bad:'collapse'},say:{
  great:'You read the iron like a leaning pine. One blow, in the right place. It falls apart.',good:'You find the weak link. The axe does the rest.',
  cost:'You find it, and it breaks, and the recoil nearly takes your arm off.',bad:'You hit the wrong link. The chain holds. The cave roof doesn’t.'}},
 {t:'Curtis: Just hit the chain as hard as you can.',to:'collapse',say:{good:'The chain breaks. So does the ceiling.'}},
 {t:'Demi: Offer the Ledger your name, in place of the wyrm.',to:'endbargain'}]},

collapse:{fell:'endflood',fx:{place:'The falling cave'},
text:`The wyrm is free, and it knows it. It surges up out of the spring, and the cave was never built for that.

Stones come down. The spring comes up. Finn yells. The water, eleven weeks of it, all wants to be somewhere at once.

The wyrm’s great head swings round to you. It waits. Just for a moment.

Demi looks at Curtis. “Do you trust me?”

“Yes,” he says, and finds he means it.`,
choices:[
 {t:'Both: Grab Finn and run for the well shaft.',stat:AGILITY,risk:1,to:'endflood',say:{
  great:'You run like the water owes you money. It never even gets your boots.',good:'Up the shaft, stones bouncing off the walls, water at your heels.',
  cost:'You run, and the water runs faster. You take the last of the shaft swimming.',bad:'A stone catches Curtis on the shoulder. Demi hauls him the rest of the way by his collar.'}},
 {t:'Curtis: Hold up the roof while the others get out.',stat:MIGHT,risk:1,to:'endflood',say:{
  great:'You set your weight and the roof sets its weight, and for once in your life you’re the heavier.',good:'You hold it until the others are clear. Then you let go, and run.',
  cost:'You hold it. Your back will tell you about it for a month.',bad:'It’s too heavy. The wyrm puts its head under it beside you, and together you make it.'}},
 {t:'Demi: Climb onto the wyrm’s neck. Pull Curtis up after you.',stat:WILL,risk:1,to:'endwyrm',say:{
  great:'It rises like a held breath let go, and the roof of the world opens for it.',good:'You grab a scale. Curtis grabs you. The wyrm goes up.',
  cost:'You hang on. Barely. Your arms are shaking, and so is your laugh.',bad:'You slip. Curtis catches your wrist. The wyrm catches him in its teeth, gently, and carries you both up like kittens.'}}]},

// ---- Waking up somewhere worse
wokecell:{fx:{place:'A cell under the registry',heal:4,fact:'The Red Ledger held Curtis and Demi in a cell under the registry, and they got out'},
text:`You wake on cold stone with a headache and no shoes.

A cell under the registry. Demi is in the next one. She has already picked her lock, and she is working on yours with a hairpin and a lot of bad words.

“They took the page,” she says. “And your boots, for some reason.”

The door gives. Somewhere above, the market is waking up.`,
choices:[
 {t:'Both: Sneak up into the well market.',to:'market'},
 {t:'Demi: Follow the warm draught straight to the well.',to:'well'}]},

wokedeep:{fx:{place:'The chained spring',heal:4,fact:'Curtis and Demi woke tied to the wyrm’s chains, and the wyrm chewed them free'},
text:`You wake tied to the wyrm’s own chains, back to back.

The red coats have gone to fetch someone more important. The wyrm watches you. Then, slowly and very carefully, it bites through the ropes with its front teeth, and doesn’t even graze you.

Demi laughs, shaky. “I think it likes us.”

“I think it wants something,” says Curtis.`,
choices:[
 {t:'Both: Turn to the chains.',to:'chain'},
 {t:'Curtis: Thank the wyrm first.',to:'chain',say:{good:'It blinks, once, slow as a season. You decide that means you’re welcome.'}}]},

// ---- Four endings. The story closes. The Expanse doesn’t.
endfire:{last:true,fx:{place:'Cinderwell',heal:6,join:['the wyrm of Cinderwell'],quest:'Find Lord Mortrane and the other copy of the Red Ledger before he collects',fact:'Curtis and Demi freed the wyrm and gave Cinderwell its spring back'},
text:`The chains fall. The wyrm lifts its head and stops drinking.

By the time you climb out, the well is full to the brim. People are crying into buckets. Tilda has Finn in both arms and won’t put him down.

That evening the reader comes to find Curtis. She reads him again, with Demi’s hand in his. She writes a new word in the registry.

Nobody will tell him what it means. Everybody looks at him now.

Far off, on the Longroad, a rider in red turns his horse toward Cinderwell.`},

endbargain:{last:true,fx:{place:'Cinderwell',heal:6,gain:['a red mark on Demi’s palm'],quest:'Buy Demi’s name back from the Red Ledger',fact:'Demi traded her name to the Red Ledger to free the wyrm'},
text:`Demi puts her hand flat on the ledger. The red ink crawls off the page and into her palm.

The chains fall away from the wyrm like dead leaves.

By dusk the well is full, and the town is dancing in the square. Demi dances too, and laughs, and won’t show Curtis her hand.

Later, when she thinks he’s asleep, he hears her say her own name to the dark, over and over, as if she is afraid she will forget it.

He lies awake and makes a promise.`},

endflood:{last:true,fx:{place:'Cinderwell',heal:6,join:['Finn, the baker’s boy'],quest:'Follow the wyrm to wherever it flew',fact:'The wyrm of Cinderwell is free and flew east, and the spring is running again'},
text:`You come up out of the well on a fountain of water, all three of you, and land in the square in a heap.

The water keeps coming. It fills the well. It fills the troughs. It fills Kurtwell’s tin cup, and he stares at it, and then starts laughing.

High overhead, the wyrm goes east, with the red chains trailing off it like ribbons.

Demi is soaked to the skin, holding Curtis’s hand.

“Well,” she says. “I suppose I’m staying.”`},

endwyrm:{last:true,fx:{place:'The sky above the Ashline',heal:6,join:['the wyrm of Cinderwell'],quest:'Ride to the Ninth Seat and ask why the fire only wakes for the two of you',fact:'Curtis and Demi ride the freed wyrm of Cinderwell'},
text:`The wyrm bursts out of the well with you both on its neck, and behind it comes the water, eleven weeks of it, in one great silver breath.

Below, the whole of Cinderwell is looking up.

The wyrm climbs until the Ashline is a thin red scratch on the world. Far off, where the nine lands meet, something glints. An empty seat.

Demi holds on to Curtis. His fire is lit, and it isn’t going out.

“Where to?” she shouts.

He points.`},
};
globalThis.NinefoldTale={id:'ninefold',title:'Curtis and Demi in the Ninefold Expanse',start:'dawn',nodes,
 // Two players share the one hero: Curtis (Ashborn, fire, strong and stubborn) and Demi (Blood and Dark, quick and persuasive).
 hero:{name:'Curtis and Demi',kind:'Ashborn and Demon-blooded',cls:'Heir of the Lowfire · Daughter of the Demon King',
  about:'Two heroes played together. Curtis is Ashborn, measured as a Lowfire, whose fire only wakes when Demi holds his hand. Demi is Blood and Dark, the runaway daughter of the Demon King, hunted by the Red Ledger for her father’s debt.',
  stats:[14,13,13,15,14],face:0},
 // Shown when the engine says 'lost'.
 lost:`The cold comes in, and the warmth goes out of two joined hands.

In Cinderwell the well stays dry. The red coats write two more names in their ledger and close the book.

But on the measuring ring, in the crack of the old stone, a thread of flame still curls, no bigger than a candle.

It is waiting for someone to hold on.`};
})();
