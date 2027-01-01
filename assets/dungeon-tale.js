// The built-in opening adventure for Mythic Storyvs Adventures (Talebound). Written by hand, so anyone can play with no AI and no login.
// Words only: every rule lives in assets/dungeon-engine.js. The opening scene and its four choices are Curt's own (plan, section 19).
// scripts/check-dungeon-tale.mjs walks every path. stat is an index into DungeonEngine.STATS: Might, Agility, Wits, Will, Charm.
(()=>{
const MIGHT=0,AGILITY=1,WITS=2,WILL=3,CHARM=4;
const nodes={

// ---- The Salted Hart
hart:{fx:{place:'The Salted Hart',quest:'Find out why the woman in the grey cloak is watching the door'},
text:`The Salted Hart. Smoke, and a fire that’s losing. Somewhere near it, a man is arguing with a dog and not winning.

A woman in a grey cloak sits alone with her back to the wall. She’s watching the door. She’s been watching it since before you came in.

You catch her eye. She doesn’t look away. She tips her head — like she’s been waiting for you.

Nobody else in here has noticed her.`,
choices:[
 {t:'Go over. Sit down uninvited. Ask why she’s been staring.',to:'sit'},
 {t:'Stay put. Watch who else comes in.',to:'watch'},
 {t:'Ask the tavern keeper about her.',to:'keeper'},
 {t:'Leave.',to:'yard'}]},

sit:{fell:'wokehart',
text:`She moves her cup to make room, as if this had all been arranged.

“You can see me,” she says. She sounds like someone testing a bad tooth.

A serving boy puts a plate down where her hand was. She’s already moved it. He doesn’t say sorry. He isn’t rude. As far as he knows, there’s nobody to be sorry to.

“I wasn’t staring at you,” she says. “I was staring at everyone. You’re the one who stared back.”`,
choices:[
 {t:'Ask what she’s waiting for.',to:'wenna'},
 {t:'Watch her hands while she talks. Decide if she’s lying.',stat:WITS,risk:1,to:'wenna',say:{
  great:'She isn’t lying. She’s ashamed of something, and it isn’t something she did to you.',good:'She isn’t lying. She’s leaving something out, and it bothers her.',
  cost:'She isn’t lying. She also sees you checking, and sits back a little.',bad:'You watch her hands so closely that you put your elbow in the candle.'}},
 {t:'Call the keeper over. See what he does.',to:'keeper'}]},

watch:{fell:'wokehart',
text:`You watch. A carter comes in and shakes off the rain. Two sisters come in with a crate of hens, and an argument about the hens.

The place fills up. Nobody takes the chairs near the woman in grey. A drover starts to sit in her lap. She leans aside, he thinks better of it, and he wanders off looking puzzled.

Only the dog looks at her. It looks at nothing else.

“There’s nobody there,” the man tells it.

The dog sighs.`,
choices:[
 {t:'Take the dog’s side. Go and talk to her.',to:'wenna'},
 {t:'Get closer without being seen. Find out what she’s watching for.',stat:AGILITY,risk:1,to:'wenna',say:{
  great:'You’re in the next chair before she knows it. “Oh, you’re good,” she says.',good:'You get close enough to see that she’s counting under her breath. She stops when she sees you.',
  cost:'You get close. A hen gives you away.',bad:'You trip over the crate of hens. The hens take it personally.'}},
 {t:'Decide it’s none of your business. Leave.',to:'yard'}]},

keeper:{fell:'wokehart',
text:`The keeper looks where you’re looking.

“What woman?” he says.

He isn’t being clever. He squints at the corner, and his eyes slide off it like a wet plate off a shelf.

“I don’t use that table,” he says. “Can’t tell you why. I go to wipe it, and then I’m somewhere else, wiping something else.” He thinks about this and doesn’t like it. “Somebody keeps eating the suppers, though.”

Behind him, the fire drops a little lower.`,
choices:[
 {t:'Take a cup over to the table he can’t see.',to:'wenna'},
 {t:'Ask him gently what else he’s forgotten this year.',stat:CHARM,risk:1,to:'wenna',say:{
  great:'“There were two of them,” he says slowly. “A brother.” Then it’s gone again, and he looks sorry.',good:'“A name,” he says. “It’s on the tip of my tongue. It’s been there since last winter.” You go to the corner to ask.',
  cost:'He goes quiet, then charges you for a drink you haven’t had. You go and ask her yourself.',bad:'He bangs down a mug to end the talk. Your fingers were under it.'}},
 {t:'Take a stool at the end of the bar. Watch the room.',to:'watch'},
 {t:'This is not your trouble. Leave.',to:'yard'}]},

yard:{fell:'wokehart',fx:{place:'The yard of the Salted Hart'},
text:`You leave. It’s a sound decision, and it lasts as far as the gate.

Two men are coming up the road. Long coats, no lantern, no hurry. It’s raining. They aren’t wet.

Where they step, they leave white footprints. You touch one. Salt.

Behind you, through the window, the grey woman has seen them too. She pulls her chair in and folds her hands, the way people do when they mean to be brave and haven’t much to do it with.`,
choices:[
 {t:'Go back in. Go straight to her.',to:'wenna'},
 {t:'Get behind the woodpile and listen.',stat:AGILITY,risk:1,to:{good:'overheard',bad:'bailiffs'},say:{
  great:'You could be a log. You’re a better log than some of the logs.',good:'You’re out of sight before they reach the gate.',
  cost:'You make it, along with most of the woodpile’s spiders.',bad:'The woodpile comes down on you. The bailiffs stop to look at it. You limp indoors while they’re deciding what it was.'}},
 {t:'Stand in the road and ask their business.',stat:WILL,risk:1,to:{good:'overheard',bad:'fight1'},say:{
  great:'You don’t move. In the end they stop, a little embarrassed, and talk to each other instead.',good:'They stop. They seem unsure what to do about someone who’s simply there.',
  cost:'They stop, but so close that the cold comes off them and into you.',bad:'They don’t stop. They walk you backwards across the yard and in through the door of the Hart.'}}]},

overheard:{fell:'wokehart',
text:`They wait by the gate, looking at the light in the window.

“Fire’s nearly out,” says the tall one. “Then the account’s closed. Empty chair. Nobody’s fault.”

“I don’t like the ones nobody remembers,” says the other. He has a polite voice and a paper sticking out of his pocket. “There’s no one to apologise to.”

“You don’t have to apologise.”

“I know I don’t have to.”

They straighten their coats. It’s the woman in grey they’ve come for.`,
choices:[
 {t:'Lift the paper out of the polite one’s pocket.',stat:AGILITY,risk:1,to:{good:'slipped',bad:'fight1'},say:{
  great:'He even holds the door for you. By the time he pats his pocket, the paper is on the Hart’s fire, helping.',good:'By the time he pats his pocket you’re indoors, and the paper is on the Hart’s fire. They can’t serve what they haven’t got.',
  cost:'You get it, and lose some skin on the gate. The paper goes on the Hart’s fire.',bad:'His hand closes on yours. It’s like being held by a winter. They take you inside to discuss it.'}},
 {t:'Get in ahead of them, through the kitchen.',to:'bailiffs',say:{good:'You come out of the kitchen just as the front door moves.'}},
 {t:'Step out. Ask the polite one if he likes his work.',stat:CHARM,risk:1,to:{great:'slipped',good:'bailiffs',bad:'fight1'},say:{
  great:'He thinks about it for a long time. Then he takes the tall one by the sleeve, and they go off down the road to have a talk. You go back in.',good:'“Not tonight,” he says, and he means it. But he comes on, and you get indoors ahead of him.',
  cost:'“Nobody’s asked me that,” he says, and looks so sad you wish you hadn’t. He comes on. You get indoors ahead of him.',bad:'“He does,” says the tall one, and shoves you through the door ahead of him.'}}]},

wenna:{fell:'wokehart',fx:{place:'The Salted Hart',quest:'Keep Wenna Pell from being taken tonight',fact:'Only the hero and the dog can see Wenna Pell, the woman in the grey cloak'},
text:`Her name is Wenna Pell. She says it carefully, like a stair she doesn’t trust.

“There’s a debt,” she says. “When that fire goes out tonight, the account closes. So do I.”

She nods at the door.

“They’re sending bailiffs, to make it tidy. I was hoping for someone who could see me before they got here. I’d started to think I’d have to manage with the dog.”

By the fire, the dog lifts its head. It isn’t looking at her now. It’s looking at the door.`,
choices:[
 {t:'Tell her you’ll stand with her.',to:'bailiffs',say:{good:'“You haven’t heard the bad part,” she says. She moves her chair closer all the same.'}},
 {t:'Ask what’s in it for you.',to:'bailiffs',say:{good:'“Half a supper,” she says. “And you’d get to be somebody who did.” She pushes the plate across.'}},
 {t:'Work out the ways in and out before anyone uses them.',stat:WITS,risk:1,to:'bailiffs',say:{
  great:'Front door, kitchen, and a cellar hatch the keeper has stood a barrel on. The barrel is empty. Good.',good:'Front door, kitchen, cellar. You’d pick the kitchen. So would anyone.',
  cost:'Front door, kitchen, and a window that turns out to be painted on. You’ve just run out of time to look for more.',bad:'You find the loose step by the kitchen. You find it with your shin.'}}]},

bailiffs:{fell:'wokehart',fx:{place:'The Salted Hart'},
text:`The door opens. The cold comes in first. Two men come in after it.

Long coats, white in the seams, like a tidemark. One is tall. One is polite: he wipes his feet, and it makes things worse.

“Wenna Pell,” the polite one tells the room. “Paper to serve.”

The room goes on with its supper. The bailiffs look along the tables, one at a time. They haven’t got to the corner yet.

They’re going to get to the corner.`,
choices:[
 {t:'Stand between them and the corner.',to:'fight1',say:{good:'“Oh dear,” says the polite one, and takes off his gloves.'}},
 {t:'Tell them the grey woman left an hour ago.',stat:CHARM,risk:1,to:{good:'slipped',bad:'fight1'},say:{
  great:'You add that she was crying. The polite one is out of the door before you’ve finished.',good:'“On foot?” says the polite one. “In this?” They go to look.',
  cost:'They believe you. They also write down your description.',bad:'“An hour ago,” says the tall one, “we were on that road.” He moves you aside, using the wall.'}},
 {t:'Throw everything dry you can lift onto the fire.',stat:MIGHT,risk:1,to:{good:'slipped',bad:'fight1'},say:{
  great:'Logs, a bench, and a painting nobody liked. The fire stands up and roars. The bailiffs step back from it, blinking, and keep stepping.',good:'The fire jumps. The account is open while it burns, and they know it. They back out of the door.',
  cost:'The fire jumps. So does the keeper. That was his good chair. The bailiffs back out.',bad:'The bench is heavier than it looks. It comes down on your foot, and the tall one comes round the end of it.'}},
 {t:'Ask to read the paper. All of it. Slowly.',stat:WITS,risk:1,to:{good:'slipped',bad:'fight1'},say:{
  great:'There’s a spelling mistake in the second line. The polite one goes white, or whiter. They leave to have it done again.',good:'It says “when the fire is out”. You point at the fire. “Ah,” says the polite one. They go outside to wait.',
  cost:'You find the line that sends them back outside. You’ve also read the rest, and wish you hadn’t.',bad:'You’re still on the first line when the tall one takes the paper back, and most of your breath with it.'}}]},

fight1:{fell:'wokehart',fx:{place:'The Salted Hart',foes:[{name:'the tall bailiff',strength:1},{name:'the polite bailiff',strength:1}]},
text:`The tall one comes first. He’s in no hurry. He has the look of someone moving furniture.

“This is obstruction,” says the polite one, behind him. “I only mention it.”

A mug goes over. Somebody’s hens start up. Around you, people pick up their plates and shift along without quite asking themselves why.

The woman in the grey cloak has got to her feet. She’s holding a fork. You can see she’s never fought anyone in her life and is about to start.`,
round:{
 great:['There’s a crunch like a boot on frost, and {foe} looks down, surprised to find so much of himself on the floor.','You put {foe} over a table. The two people eating at it lift their bowls to let him by.','You move before you’ve thought about it. It’s a good move. You see {foe} think so too.'],
 good:['You catch {foe} square. Salt runs out of his sleeve and keeps running.','A solid one. You leave {foe} leaning on the bar like a man who’s had bad news.','Something gives, and it isn’t you. You hear {foe} say “Ah.”'],
 cost:['You get through to {foe}, and his cold hand gets through to you.','You drive {foe} back a step. It costs you a mouthful of salt and a bruise you’ll hear from tomorrow.','You both go into the wall, you and {foe}. He gets the worse half of the wall. Only just.'],
 bad:['You miss. You’re moved, firmly, by {foe}, into a table.','The floor is wet and white and gone from under you, and {foe} is still standing.','A cold hand takes you by the collarbone, and {foe} puts you down somewhere you didn’t choose.']},
choices:[
 {t:'Hit him like you mean it.',act:'strike',stat:MIGHT,risk:1,to:'won'},
 {t:'Get round behind him, where the seams are.',act:'strike',stat:AGILITY,risk:1,to:'won'},
 {t:'Stand where you are. Let him find out you don’t move.',act:'strike',stat:WILL,risk:1,to:'won'},
 {t:'Grab the woman in grey and get her into the pantry.',act:'flee',stat:WITS,risk:1,to:'slipped',say:{
  great:'You leave them a chair with a tablecloth over it. They’re still reading it their paper when you shut the pantry door.',good:'You pull the pantry door shut and hold it. They knock, wait, and in the end go back outside.',
  cost:'You get her in and the door shut. The last thing through the gap is a cold fist, and it finds you.',bad:'Wrong door. It’s a cupboard. It’s full of brooms, and now so are you.'}}]},

won:{fx:{mark:true,heal:2,fact:'The bailiffs came apart into salt and empty coats on the floor of the Salted Hart'},
text:`Two coats on the floor. A good deal of salt. Nobody in either of them.

The polite one’s hat turns in a circle, slower and slower, and lies down.

“Who’s spilled that?” says the keeper. He fetches a broom.

Nobody saw a fight. They saw a draught, and some clumsiness. Someone is already telling it as a story about somebody’s hens.

Wenna Pell puts down her fork. Her hand is shaking. “A year,” she says. “A whole year, and you just stood up.” She wipes her eyes on the grey cloak. “Now I’ll have to tell you the truth.”`,
choices:[
 {t:'Sit down. Ask for all of it.',to:'tally'},
 {t:'Pour her a drink first. Then listen.',to:'tally',say:{good:'She drinks it in one go. The keeper frowns at the empty cup, and at you, and decides it was you.'}}]},

slipped:{fx:{place:'The Salted Hart',mark:true,heal:1,fact:'The bailiffs are outside on the road, waiting for the fire in the Salted Hart to go out'},
text:`The bailiffs have gone. Not far.

You can see them from the window, standing down the road like two posts someone forgot to put a fence on. They’ll wait for the fire. Waiting is most of the job.

In the corner, Wenna Pell pulls the grey cloak round her and lets out a breath.

“Nobody’s done a thing for me in a year,” she says. “I’d forgotten how annoying it is. Now I’ll have to tell you the truth.”`,
choices:[
 {t:'Sit down. Ask for all of it.',to:'tally'},
 {t:'Put a log on the fire. Let her start when she’s ready.',to:'tally',say:{good:'It’s a damp log. It hisses. She watches it catch, and then she starts.'}},
 {t:'Ask what happens when the fire goes out.',to:'tally',say:{good:'“Then you’ll look at this chair,” she says, “and wonder why you’re sitting across from it.”'}}]},

wokehart:{fx:{place:'The Salted Hart',heal:4,fact:'The bailiffs served their paper on Wenna Pell and will come back for her when the fire is out'},
text:`You wake under a table with salt in your mouth.

Somebody has folded a grey cloak and put it under your head. The woman it belongs to sits on the floor beside you with her arms round her knees. You can see the table leg through her, if you look. You try not to look.

“They served the paper,” says Wenna Pell. “They’ll be back when the fire’s out. They took your supper, too. I don’t think that part was official.”

The fire is a good deal lower than it was.`,
choices:[
 {t:'Give her the cloak back. Ask what this is about.',to:'tally'},
 {t:'Get up. Say you’re not finished.',to:'tally',say:{good:'“No,” she says, looking at you. “You’re not, are you.” It seems to cheer her up more than it does you.'}}]},

tally:{fx:{mark:true,heal:1,gain:['half a tally stick'],quest:'Settle the Pells’ debt under the Salted Hart before the fire goes out',fact:'Ivo Pell borrowed an hour from the Assessor to save the whole shift, and Wenna has been paying for it'},
text:`“There are salt workings under this floor,” Wenna says. “They flooded, with my brother’s whole shift inside. Something down there keeps the books. The Assessor. Ivo borrowed an hour of dry from it. Everyone walked out but him.

“I signed to pay it off. It’s been taking it out in being noticed.”

She gives you half a stick, split lengthwise, with one deep notch. “Our half of the tally. I can’t go down. The door knows me.”

By the fire, the man, Pask, is telling the dog, Alderman, that there’s nobody there.`,
choices:[
 {t:'Ask Pask for the loan of his dog.',to:'dog'},
 {t:'Go down to the cellar, alone and now.',to:'cellar'},
 {t:'First, get the whole room feeding that fire.',to:'room'}]},

room:{fx:{mark:true,fact:'The whole room at the Salted Hart is feeding the fire, without knowing who it is for'},
text:`You tell the room that the fire’s going out. You leave it at that.

“Wood costs money,” says the keeper.

An old woman gets up, looks him in the eye, and puts her stool on. After that it’s a contest. A hen crate goes on, less its hens. Pask gives up his walking stick, and the dog watches it go with real grief.

Nobody asks what it’s for. People like a fire, and they like to be asked.

In her corner, Wenna has both hands over her mouth.`,
choices:[
 {t:'Ask Pask if you can borrow the dog as well.',to:'dog'},
 {t:'Slip away to the cellar while they’re busy.',to:'cellar'}]},

// ---- Under the floor
dog:{fell:'gallerydog',fx:{place:'The cellar of the Salted Hart',join:['Alderman the dog']},
text:`“He doesn’t fetch,” says Pask. “He doesn’t come when he’s called. He’ll disagree with you.”

Alderman is already at the cellar steps, waiting for you to catch up.

Down there, behind the barrels, is a white door. It’s cold to stand near. No handle. No keyhole. Just a slot, long and thin, about the width of half a stick.

Alderman sits down in front of it. From what Pask said, this may be the first time he’s sat for anyone.`,
choices:[
 {t:'Put the tally in the slot.',to:'gallerydog',say:{good:'The door thinks about it, opens, and hands the stick back.'}},
 {t:'Listen at the door first.',stat:WITS,risk:1,to:'gallerydog',say:{
  great:'Snoring. Something very large, a little to the left. You use the tally, quietly, and keep right.',good:'Snoring, and a pen scratching. You use the tally. The door opens and hands it back.',
  cost:'Snoring. Also, your ear is stuck to the door. You get most of it back, and the tally does the rest.',bad:'You lean on the door just as Alderman noses the tally into the slot. You go in face first.'}},
 {t:'Ask Alderman what he thinks.',to:'gallerydog',say:{good:'He thinks you’re the one with the stick. You use it. The door opens, and hands it back.'}}]},

cellar:{fell:'wokesalt',fx:{place:'The cellar of the Salted Hart'},
text:`The cellar is where the Hart keeps its ale, its onions, and a white door it doesn’t talk about.

The door is behind the barrels. It’s salt all the way through, and cold to stand near. No handle. No keyhole. Just a slot, long and thin, about the width of half a stick.

Overhead, boots, and somebody laughing. It sounds like a long way up already.

On the other side of the door, something heavy walks past. It stops. It walks back.`,
choices:[
 {t:'Put the tally in the slot.',to:'gallery',say:{good:'The door thinks about it, opens, and hands the stick back. The footsteps have moved off.'}},
 {t:'Put your shoulder to the door.',stat:MIGHT,risk:1,to:'gallery',say:{
  great:'It opens so fast that you could swear it was frightened.',good:'It grinds, it gives, and you’re in.',
  cost:'It gives in the end. So does something in your shoulder. Still, you’re in.',bad:'It doesn’t give at all. You slide down it. Then it swings open by itself, which is worse.'}},
 {t:'Knock.',to:'gate',say:{good:'The footsteps come straight to the door. It opens. Whoever it is, they weren’t expecting manners.'}}]},

gallery:{fell:'wokesalt',fx:{place:'The salt workings'},
text:`Shelves, cut into the salt, running back past where the light gives up. On the shelves, jars. On the jars, labels.

A good singing voice. The smell of a kitchen. Somebody’s temper, sealed twice. The name of a first dog.

It’s what people had to pay with. The salt has kept it all fresh. That’s what salt’s for.

A long way down the gallery there’s a lamp, and heavy footsteps going to and fro in front of it.`,
choices:[
 {t:'Look for the jar with Wenna in it.',to:'shelf'},
 {t:'Walk towards the lamp like you’re expected.',to:'gate'},
 {t:'Go round the footsteps, in the dark, by feel.',stat:AGILITY,risk:2,to:{good:'ivo',bad:'gate'},say:{
  great:'You pass close enough to hear it muttering the names of people it’s let through. It doesn’t say yours.',good:'You keep a hand on the wall and your breath to yourself. The footsteps never change.',
  cost:'You find a step that isn’t there, then a floor that is. The footsteps pause, and go on. You creep by.',bad:'You go off the edge of a cutting and land badly, in front of a pair of very large feet.'}}]},

gallerydog:{fell:'ivodog',fx:{place:'The salt workings'},
text:`Shelves, cut into the salt, and on the shelves, jars. Each one has a label. A good singing voice. The smell of a kitchen. Somebody’s temper, sealed twice.

It’s what people had to pay with. Alderman has no interest in any of it. He’s got a scent, and he’s towing it in like a rope.

It leads past a doorway. Asleep in the doorway, sitting up, is something built out of pit-props and packed salt. It has a badge. The badge says PORTER. The snores shake dust from the roof.`,
choices:[
 {t:'Follow Alderman through the low gap in the wall.',to:'ivodog',say:{good:'It’s a tight fit, and it goes on longer than you’d like. A tail goes ahead of you, wagging.'}},
 {t:'Step over the Porter’s legs. Take the straight way.',stat:AGILITY,risk:1,to:'ivodog',say:{
  great:'You step over like it’s a sleeping cat. Alderman gives you a look that might be respect.',good:'One leg. Two legs. There’s a third leg. Nobody warned you about the third leg, but you manage.',
  cost:'You’re nearly over when it mumbles “Mind how you go.” You stand on one foot until your knee shakes.',bad:'It turns over in its sleep. For a moment you’re part of the bed.'}},
 {t:'Read the labels as you go by.',stat:WITS,risk:1,to:'ivodog',say:{
  great:'Wenna’s jar. The ticks for what she’s paid run off the label and down to the floor. You have a stick with one notch.',good:'You see Wenna’s name. Under it there are ticks, more ticks than one hour could ever want.',
  cost:'You see Wenna’s name, and stop, and nearly lose the dog.',bad:'You’re reading so hard that you walk into the end of the shelf.'}}]},

shelf:{fell:'wokesalt',fx:{fact:'The Assessor has taken far more from Wenna than the one hour Ivo borrowed'},
text:`You find it by the light. It glows a little, like a window seen from the road.

W. PELL, says the label. BEING NOTICED. ON ACCOUNT.

It won’t lift. You try it both ways. It’s not stuck. It’s owed.

Under the name somebody has made a neat tick for every payment. The ticks fill the label. They go down the front of the shelf, and the next shelf, and along the wall.

You have a stick in your hand with one notch in it.`,
choices:[
 {t:'Follow the ticks. See where they come from.',stat:WITS,risk:1,to:{good:'ivo',bad:'gate'},say:{
  great:'They lead round three corners and straight to the desk of the person making them. You never even meet the footsteps.',good:'The ticks lead you along the back wall, behind the footsteps, towards the scratch of a pen.',
  cost:'It takes you two wrong turnings and an age you haven’t got, but the ticks lead to a pen, still scratching.',bad:'You follow the ticks with your nose to the wall until the wall stops, and you drop into the next gallery.'}},
 {t:'Put all your strength into that jar.',stat:MIGHT,risk:1,to:'gate',say:{
  great:'It moves by the width of a hair. Up in the Hart, you’d swear, somebody just turned to look at an empty corner. Then the footsteps come.',good:'It moves a hair. It rings like a bell. The footsteps stop, and then come this way.',
  cost:'It doesn’t move. It rings, though, and goes on ringing. The footsteps come this way.',bad:'Your hands slip and your knuckles find the shelf. Every jar rings. The footsteps come this way.'}},
 {t:'Tell the jar you’ll be back. Go to the lamp.',to:'gate',say:{good:'It’s only a jar. It gets a bit brighter, all the same.'}}]},

gate:{fell:'wokesalt',fx:{place:'The salt workings'},
text:`It fills the passage. It’s made of pit-props and packed salt, with a lamp where you’d want a face. It has a badge. The badge says PORTER.

“Business,” it says.

The voice is like a cart on gravel, and very tired. White dust falls off its shoulders. It’s been standing here long enough to become part of the wall and then change its mind.

Behind it there are shelves of jars, every one labelled, and a warm light, and a pen scratching.`,
choices:[
 {t:'Show it the tally. Say you have an appointment.',stat:CHARM,risk:1,to:{good:'ivo',bad:'porter'},say:{
  great:'“At last,” it says. “Nobody ever has an appointment.” It holds up the lamp so you can see your way.',good:'It bends down, looks at the stick, and stands aside. You feel a bit bad about it.',
  cost:'It lets you by, but makes you wait first, for no reason except that it’s allowed to.',bad:'“There are no appointments,” it says. “I’d know.” It shuts the passage with one arm. You were in the passage.'}},
 {t:'Tell it, kindly, that its shift is over.',stat:WILL,risk:1,to:{good:'porterdown',bad:'porter'},say:{
  great:'The lamp comes up. “Say that again,” it says. You do.',good:'You hold its gaze, or its lamp. You don’t blink. Something in it creaks.',
  cost:'It takes you three tries, each harder than the last. Then something in it creaks.',bad:'“Don’t,” it says. “They used to joke like that.” The arm comes round before you can say you weren’t joking.'}},
 {t:'Dive past when it lifts the lamp.',stat:AGILITY,risk:1,to:{good:'ivo',bad:'porter'},say:{
  great:'You’re by before the lamp’s all the way up. “Next,” it says, to nobody.',good:'Under the arm, over the foot, and round the corner. It’s still turning round.',
  cost:'You get by, and leave a good patch of skin on the wall.',bad:'It’s slow, but there’s such a lot of it. You bounce.'}},
 {t:'Go through it.',to:'porter'}]},

porter:{fell:'wokesalt',fx:{foes:[{name:'the Porter',strength:2}]},
text:`The Porter takes off its lamp and hangs it on a nail, where it won’t get broken. It’s careful about it.

Then it hits the wall beside you, and the wall loses.

“Nobody past,” it says, “without business.” It sounds like something it was told once, by somebody who then went home.

The passage is narrow. The roof is held up by old timber. Some of the timber is the Porter.`,
round:{
 great:['A prop goes, and then another, and {foe} sits down on one knee to think about it.','You find the one plank everything else is leaning on. So does {foe}, a moment later.','You’re faster than a wall. It turns out that’s all you need to be, and {foe} staggers.'],
 good:['A slab of salt comes off {foe} and breaks on the floor like a plate.','Something cracks, deep in, and {foe} lists like a cart with a bad wheel.','That one counted. You hear the timber in {foe} complain.'],
 cost:['You split a prop. In return you get an elbow the size of a barrel from {foe}.','You break a piece off {foe}, and the piece lands on you.','It works. You also find out what the wall tastes like, thanks to {foe}.'],
 bad:['You’re swept down the passage by {foe} like something off a doorstep.','You hit the strongest part of {foe}. You both notice.','The roof drops a little salt and {foe} drops a lot of arm.']},
choices:[
 {t:'Kick out the props it’s standing on.',act:'strike',stat:MIGHT,risk:1,to:'porterdown'},
 {t:'Find the one plank that’s holding it all up.',act:'strike',stat:WITS,risk:1,to:'porterdown'},
 {t:'Walk straight at it. Make it be the one to step back.',act:'strike',stat:WILL,risk:1,to:'porterdown'},
 {t:'Run for the light behind it.',act:'flee',stat:AGILITY,risk:1,to:'ivo',say:{
  great:'You run up its arm, along its shoulder and off the other side. It says “Oi,” rather admiringly.',good:'You’re past. It starts to turn round. That will take it a while.',
  cost:'You’re past, helped along by a swipe that lands you most of the way there.',bad:'The gap you were aiming for turns out to be its other arm.'}}]},

porterdown:{fx:{mark:true,heal:1,fact:'The Porter under the Salted Hart has laid down its post'},
text:`The Porter sits down. It does this in pieces, props first, then the rest. The lamp stays lit.

“Is it morning?” it asks.

You work it out. There would have been a whistle to end the shift. The whistle went under with everything else. Nobody ever came to say.

So it’s stood here, all this time, being good at its job.

Past it, a door is open a crack. A pen is scratching.`,
choices:[
 {t:'Tell it yes. It’s morning. It can go home.',to:'ivo',say:{good:'“Ah,” it says. The lamp goes down, gently, like somebody else is doing it. What’s left is timber and salt.'}},
 {t:'Ask it what the Assessor is like.',to:'ivo',say:{good:'“Fair,” it says, after a while. “Not kind. I don’t think anyone told it that was allowed.” Then it’s only timber and salt.'}}]},

wokesalt:{fx:{place:'The salt workings',heal:4,fact:'A tune the hero used to hum is in a jar under the Salted Hart'},
text:`You wake on a shelf, between somebody’s singing voice and somebody’s patience.

There’s a label tied to your wrist. It says UNCLAIMED.

You used to have a tune you hummed when you were working. You remember having it. You go to hum it, and there’s nothing there, just a clean place where it was.

The small jar next to you is humming.

Whoever put you here still has a lot to do. You can hear the pen.`,
choices:[
 {t:'Tie your label to the jar, so you can find it. Follow the pen.',to:'ivo',say:{good:'Now it’s claimed. It hums a little louder, on purpose, you think.'}},
 {t:'Shout. Tell whoever it is that you’re not stock.',to:'ivo',say:{good:'The pen stops. “We don’t shout, please,” calls a voice. “It upsets the jars.” You go and find the voice.'}}]},

ivo:{fell:'court',fx:{place:'The clerk’s room under the Salted Hart',mark:true,heal:1,fact:'Ivo Pell is alive under the Salted Hart, copying the Assessor’s book'},
text:`A young man on a high stool, copying names out of one book into another book just like it. Ink to the elbows. He has Wenna’s face with the worry taken out, and it doesn’t suit him.

He isn’t chained. His shadow is nailed to the floor. One nail, very neat.

“Do you have an appointment?” he says. Then, less sure, “I had a sister. She’s in here somewhere.” He pats the book.

Behind him is a door. ASSESSOR, it says. PLEASE KNOCK.`,
choices:[
 {t:'Put the tally in his hand.',to:'court',say:{good:'His thumb finds the notch. “It was only an hour,” he says. He gives the stick back and gets down to open the door for you, as far as the nail will let him.'}},
 {t:'Tell him about Wenna, and the fire, and the year.',stat:CHARM,risk:1,to:'court',say:{
  great:'“She hums when she’s cross,” he says suddenly. The nail in his shadow jumps. “Go in. Don’t let it be reasonable at you.”',good:'He stops writing. It’s plainly the first time in a year. “Go in,” he says. “Quick. Please.”',
  cost:'He listens, and nods, and writes it down. Then he looks at what he’s written, and points at the door.',bad:'He gets up too fast, and the nail pulls him back. The inkwell goes over, and the stool, and then you. “Just go in,” he says.'}},
 {t:'Turn the book round. Look for your own name.',stat:AGILITY,risk:1,to:{good:'ledger',bad:'court'},say:{
  great:'He’s still saying “appointment” when you’ve found the page.',good:'You have it round and open before he’s finished blotting.',
  cost:'You get it round. The ink isn’t dry, and now it’s on you, and it’s very cold.',bad:'The book shuts on your hand. It’s a heavy book. Behind the door, a voice says, “Send them in.”'}}]},

ivodog:{fell:'court',fx:{place:'The clerk’s room under the Salted Hart',mark:true,heal:3,part:['Alderman the dog'],fact:'Ivo Pell is alive under the Salted Hart, and Alderman the dog is keeping him company'},
text:`By the time you’ve got your breath back, Alderman has found who he was after.

It’s a young man on a high stool, copying names from one book to another. He has Wenna’s face with the worry taken out. He isn’t chained. His shadow is nailed to the floor. One nail, very neat.

His hand goes down by itself and scratches the dog’s ear. “Alderman,” he says. He looks astonished. “Ivo. I’m Ivo.”

Alderman lies down on his feet. That’s him settled.

Behind them is a door. ASSESSOR. PLEASE KNOCK.`,
choices:[
 {t:'Ask Ivo what else he remembers.',to:'court',say:{good:'“An hour,” he says. “I asked for one hour. Why am I still here?” It’s a good question. You take it to the door.'}},
 {t:'Ask him to look you up in the book.',to:'ledger',say:{good:'“I shouldn’t,” he says. Alderman yawns at him. He turns the pages.'}},
 {t:'Try to pull the nail out.',stat:MIGHT,risk:1,to:'court',say:{
  great:'It comes half out. Ivo gasps like a man whose boots have been taken off. The door behind him opens by itself.',good:'It shifts. It doesn’t come, but it shifts. “It’ll want settling in there,” says Ivo. You knock.',
  cost:'It shifts a little. It takes the skin off your fingers in exchange. Everything down here is an exchange. You knock.',bad:'It doesn’t shift. You do, backwards, into the door, which opens.'}}]},

ledger:{fell:'court',fx:{fact:'The hero’s name is in the Assessor’s book, in ink older than the hero'},
text:`Names, in columns. Half the valley is here, each with a small sad thing written next to it.

Near the front, where the ink’s gone brown, is a name you know. {name}.

There’s nothing next to it. No debt, no payment. Just the words BROUGHT FORWARD.

It’s been there longer than you’ve been alive.

“I only copy them,” says Ivo. “That one was here when I came. I think it was here when the book came.”`,
choices:[
 {t:'Leave it for now. Knock on the door.',to:'court'},
 {t:'Tear the page out.',stat:WILL,risk:1,to:'court',say:{
  great:'It comes out clean. The same name is on the page beneath. You could swear the book is sorry about it.',good:'It comes out. The same name is on the page beneath. You put the book down and knock.',
  cost:'It comes out in shreds, and the shreds crawl back. You knock.',bad:'The page cuts you for it, all the way across the palm. Behind the door, a voice says, “Come in, then.”'}}]},

// ---- The Assessor
court:{fell:'sign',fx:{place:'The Assessor’s office',mark:true,fact:'The Assessor is not cruel. It keeps the book because nobody has told it to stop'},
text:`You’re in the chair before you remember sitting down.

“People don’t,” says the Assessor. “Remember. It saves time.”

It’s large and careful, and salt all through. It wears spectacles. It doesn’t need them. On the wall hangs the other half of a tally. On the desk: the book, a pen, and a lamp with an open flame.

“An hour was lent. The Pell account closes with the fire. I take no pleasure in it.” It considers. “I take no anything in it.”`,
choices:[
 {t:'Hold your half of the tally up against the other half.',stat:WITS,risk:1,to:{good:'proof',bad:'question'},say:{
  great:'You don’t say a word. You just hold them side by side and let it look.',good:'“That isn’t usual,” says the Assessor. It doesn’t say you can’t.',
  cost:'It takes you a while to find which way up they go. It waits, which is worse than being hurried.',bad:'You reach across the desk, and the cold off it bites to the elbow. You sit back down. Its pen has stopped, though.'}},
 {t:'Ask what happens to it when everyone’s paid.',to:'question'},
 {t:'Offer to owe the hour yourself.',to:'sign'},
 {t:'Knock the lamp onto the book.',stat:AGILITY,risk:1,to:{good:'burning',bad:'sign'},say:{
  great:'It’s done before you’ve quite decided. The oil goes exactly where you’d want it.',good:'The lamp goes over. The oil runs. The Assessor says, “Oh.”',
  cost:'The lamp goes over, and takes your sleeve and some of you with it. But the book has caught.',bad:'It catches the lamp. It catches your wrist as well, and cold goes up the bone. “Please don’t,” it says, and hands you something else to hold.'}}]},

question:{
text:`The pen has stopped.

“Nobody asks that,” says the Assessor.

It was put here when the first pick went in, it tells you, to see that nobody took more than they gave. That was all. It was told that somebody would come, one day, and say when it was enough.

It looks past you at the door. It has clearly spent a lot of time looking at that door.

You’ve seen that look once already tonight. She was wearing a grey cloak.`,
choices:[
 {t:'Say it’s enough. Lay your half of the tally on the desk.',to:'proof',say:{good:'It takes the other half down from the wall. Its hands aren’t quite steady.'}},
 {t:'Say you’ll owe the hour, if it lets the Pells go.',to:'sign'},
 {t:'It’ll never stop by itself. Put the lamp to the book.',to:'burning',say:{good:'It sees you reach for the lamp. It has plenty of time to stop you. It folds its hands.'}}]},

proof:{fx:{fact:'The Pells’ debt was paid long ago, and the Assessor kept taking by mistake'},
text:`Two halves of one stick, side by side. One deep notch runs across both. That’s the hour.

Then yours stops, and the Assessor’s goes on. Little cuts, very neat, down the edge and over the back.

“Interest,” says the Assessor.

“We never agreed interest,” says Ivo Pell. He’s standing in the doorway. He has a nail in his hand.

The Assessor counts. It takes off its spectacles and counts again.

“Oh,” it says. “Oh, no. How many others?”`,
choices:[
 {t:'Tell it to give everything back. Tonight.',to:'endpaid',say:{good:'“Yes,” it says, already pulling down jars. “Yes. Of course. Tonight.” It sounds like somebody being let out.'}},
 {t:'Offer to go through the first page with it.',to:'endpaid',say:{good:'It moves its chair over to make room. Nobody’s ever sat on that side of the desk. By the end of the page it can do it alone.'}},
 {t:'Sorry isn’t enough. Burn the book.',to:'burning',say:{good:'It looks at the lamp in your hand, and at the notches. It doesn’t argue.'}}]},

sign:{fell:'endowed',
text:`The pen is in your hand. You don’t remember picking it up.

The paper is short. It has your name at the top, {name}, spelled right. One hour, it says. To be taken when asked for.

“It closes the Pell account,” says the Assessor. “They go home. The hour is yours to owe.” It straightens the paper a little. “I should tell you that I don’t say which hour. It might be a dull one.”

It’s honest, in its way.

“It isn’t usually a dull one.”`,
choices:[
 {t:'Sign it.',to:'endowed',say:{good:'It’s a good pen. That’s somehow the worst part.'}},
 {t:'Cross out “when asked for”. Write “when I’m ready”. Then sign.',stat:WITS,risk:1,to:'endowed',say:{
  great:'It reads the change twice. “Nobody’s ever done that,” it says, and it initials it, and you’d swear it’s pleased.',good:'“Hm,” says the Assessor. It lets it stand.',
  cost:'It lets it stand. Then it adds a line of its own, too small to read.',bad:'The pen turns in your fingers, bites, and signs for you. Your line stays crossed out. So does your correction.'}},
 {t:'Put the pen down. Put the tally down next to it.',to:'proof',say:{good:'“Ah,” says the Assessor. It gets up, and takes the other half off the wall.'}},
 {t:'Hold the paper in the lamp. Then the book.',to:'burning',say:{good:'The paper goes first. It makes a good taper.'}}]},

burning:{fell:'endfree',fx:{mark:true,fact:'The hero burned the Assessor’s book, and every debt in it'},
text:`The book goes up as if it had been waiting to. Names lift off the pages and go out through the wall.

In the gallery, every jar starts to ring.

The Assessor watches with its hands folded. “I don’t know how to do anything else,” it says, not really to you.

Ivo Pell is in the doorway. His shadow has come loose from the floor, and it’s pulling him towards the stairs.

Something cold drips on your neck. The flood has remembered that its hour is up.`,
choices:[
 {t:'Get hold of Ivo and run.',stat:AGILITY,risk:1,to:'endfree',say:{
  great:'You run like the water owes you money. It never even gets your feet wet.',good:'Up the gallery, jars bursting on both sides, and somebody’s singing voice going by overhead.',
  cost:'You run, and the water runs faster. You take the last stairs swimming.',bad:'A shelf comes down across your back. Ivo gets you up. He’s stronger than he looks. It’s all that copying.'}},
 {t:'Hold up the roof while he gets out.',stat:MIGHT,risk:1,to:'endfree',say:{
  great:'You hold it. You hold it long enough for Ivo to go, come back, and say “Are you coming?”',good:'You hold it until he’s on the stairs. Then you let go, and don’t stay to see.',
  cost:'You hold it. Your shoulders will be telling you about it for years.',bad:'The roof has been waiting a long time to come down, and it isn’t going to be told. Ivo drags you out by both arms.'}},
 {t:'Go back for the Assessor.',stat:WILL,risk:1,to:'endfree',say:{
  great:'You hold out a hand. It looks at it for some time. “I haven’t anything to give you for it,” it says. You wait. It takes the hand.',good:'“I’m not in the book,” it says. “There’s no book,” says Ivo. It thinks that over, and gets up.',
  cost:'It’s heavier than any living thing should be. You get it as far as the stairs, and it’s ashamed enough to climb.',bad:'You reach for it, and the ceiling reaches for you. The last thing you feel is a large cold arm, picking you up with great care.'}}]},

// ---- Three endings. The story closes. The world doesn’t.
endpaid:{last:true,fx:{place:'The Salted Hart',heal:6,gain:['the page with your name on it'],quest:'Find the other office, and whoever wrote your name down',fact:'The Pells are free, and the Assessor is giving back everything it took by mistake'},
text:`You bring Ivo Pell up through the cellar. The fire’s still in. Just.

The serving boy goes over to the corner and asks Wenna if she’s finished with that plate. She can’t answer him for a while.

“I wasn’t waiting for you,” she tells you later. “I was waiting for anybody who’d look. I’m glad it was you. Don’t get grand about it.” Alderman, by the fire, thumps his tail.

Ivo has something for you, from downstairs. It’s a page from the book, with your name on it, and a note in a tidy hand.

Not my ink, it says. I would ask at the other office.`},

endfree:{last:true,fx:{place:'The Salted Hart',heal:6,join:['the Assessor, out of work'],quest:'Find out what is knocking under the Salted Hart',fact:'The Pells are free, and everything kept in the salt has gone back to its owners or got loose'},
text:`The next clear thing is the floor of the Hart, and Wenna Pell, being shouted at.

“A year of suppers!” says the keeper. He can see her. She’s crying, and asking him to say it again. Ivo is holding her sleeve. Alderman is already asleep by the fire.

“I was only waiting for somebody to look,” she tells you. “You did rather more.”

All down the valley, lamps are coming on. People are sitting up in bed, remembering things.

The Assessor stands by you, dripping, with nothing to do.

Under the floor, something else that was being kept begins to knock.`},

endowed:{last:true,fx:{place:'The Salted Hart',heal:6,gain:['the grey cloak'],join:['Alderman the dog'],quest:'Find a way out of the hour you owe, before it is asked for',fact:'The Pells are free, and the hero owes the Assessor one hour'},
text:`Upstairs, the fire’s still in, and everybody has noticed Wenna Pell at once. She isn’t enjoying it as much as she’d hoped. Ivo is eating like a whole shift.

“I was waiting for somebody to look,” she tells you. “I never thought they’d pay.”

She puts the grey cloak round your shoulders. “It’s warm,” she says. “You’ll want it, when it comes for its hour.”

You ask for a drink. The keeper’s eyes slide off you, only for a moment, and come back.

Alderman gets up and sits on your foot. He’s seen this before.`},
};
globalThis.DungeonTale={id:'salted-hart',title:'The Salted Hart',start:'hart',nodes,
 // Shown when the engine says 'lost'.
 lost:`You sit down for a moment. The salt is cold, and then it isn’t.

Up in the Salted Hart, the fire goes out. The keeper looks at an empty chair in the corner, and then at another one, and can’t think why there are two.

The dog can. It lies down between them and won’t be moved.

Someone will come in, one of these nights, and look at the corner, and stay looking.`};
})();
