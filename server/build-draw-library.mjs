// Builds app/how-to-draw/library.js from the hand-picked YouTube tutorials below.
// Asks YouTube's oEmbed service about each one, so deleted, private and non-embeddable videos drop out.
// To add a tutorial: put its YouTube id on the right line and run `node server/build-draw-library.mjs`.
import { writeFileSync } from 'node:fs';

// group | subject words people might type | video ids
const PICKS = `
snoopy | snoopy | t5Ta9FXmbnw PFZFiU4N_qQ AqtYdx5WBPA 4xigyQE4U8U s6MoI9N3y3Y UtaCabs4B9k o-Io9-aL7ZM vJ_Wr5urwDw g5tj6OQ9JiI
snoopy | snoopy face head | vXmkDJlHsSc
snoopy | snoopy doghouse house | A_p_v0afk08 ij5VAtOo7mE GtEiGCGaEpw co_gqhV7OtU
snoopy | snoopy woodstock | YwQYmkSh_tg
snoopy | snoopy christmas holiday | PeHzKIZac_w qeqkP4rGokk jZz_IyI1GqM
snoopy | snoopy flying ace pilot plane | 35My9FZWhYY aZ3XXNMaOeY
snoopy | snoopy joe cool sunglasses | v-vD2xJ3ZA4
snoopy | snoopy halloween | nKcddi1JPmU Pdqd8F4NCvo
snoopy | snoopy valentine heart | 5Iso6dqXjiU dQ9UFA4Rius xHNwoR7j8FE 7nQfnJTcHSw
snoopy | woodstock peanuts bird | DxFM01sGNmI
snoopy | charlie brown peanuts | ZpjaKjNz0Eo QX-oK84O858
snoopy | charlie brown lucy peanuts | dMZ85wYreV8
snoopy | linus peanuts | BW4axNinl08
animals | dog puppy | pQKwHWaa3XA 2chDnUsXIM0 m8vHagexW5o bVBW7kQShCg q8dze-KqJTs cfCG9LdxdL8
animals | cat kitten | s6RS_anFcZM -ZKGHbZmMyk XSu24eKHShE 0WtqVg8RNio gz0hoVJDYFo Xg0HwCfu9N0
animals | horse pony | Sf5uG2wfUgQ casoasOqObI tQNbRUuzLXw tsUnITr1-U0 U8HbiLNQ3SM
animals | wolf | 6nQBMmyVspA P_dk6AGqOdQ IvQO4AvD_50 AqTq4F8GZ5g 4jRv7FhANg0
animals | butterfly insect bug | qnkHGiTvNkA WH76RcdP-YA tnVxJJQ61wc jaZeFMGcWPE 73lxEIKyX8M
animals | shark fish | gKNmP_PbpXE 61GCJus-9CQ r1Q90W4NOAs h56AdMYLLbM 3AgOha4T6Ek
animals | dinosaur trex tyrannosaurus | 9qVdkquKyoM wgjaPWXqrlM nftijU3On2M 6vxgczkzFRw P35iCfLaL8Q AeW-ACV2sZA
animals | owl bird | cDqqimnotOk A5WSreYQsdI SpgsVQHeFWY FBlnhH0CTO4 LoEgHbZKYls
animals | penguin bird | eEenczJV_l8 B70sOV5qDZw glhrmz0Q7TM 6n4rJXhDsEQ
animals | panda bear | gYV0_XxVmSo
animals | bunny rabbit fox | Fkg43HuMCMc
animals | lion elephant | nv-Y60qO_3Q
animals | lion elephant tiger monkey | kzST8Hxnv0E
animals | bird butterfly duck rabbit bunny | t8XzRlyLdqo
animals | fish duck butterfly frog | RksYGSudUO8
animals | bird fish | NDkkXgZes3c
characters | pikachu pokemon | sto4sAB0n7I PQgk-g1HaK0
characters | stitch pikachu pokemon lilo | cs_gjD06aSU VfLepU96GqU iD7vQ9Wb4oM
characters | mario super nintendo | PfYKQFckM2A GBeRvZ04wGY szjk9vyosXM AXj9pG0jiaw Asyj6G3BaqE
characters | sonic hedgehog | jo3Von4EANA GmIBTk_iD9M zM53a4ZDchc xywcmPxAtMQ
characters | spiderman spider man superhero marvel | tlfz-FS3FGs JQFui5Q2ywA TzBHHE4BZD8 uFSi2Cjv-5I WpjSqHMQgQk
characters | mickey mouse disney | zv43V1cUsn0 nMSq6UYjgs0 Yv1-WWABax4 4-LlWEnjAHU KX7pB-jjSQg
characters | garfield cat | xMWYi2jUddc nLRjc93y3No duxFO2_MMe8
characters | spongebob gary | fSNTugpyTo0
fantasy | dragon | AOsT7hqX-uE oyXj_bd7Qxo Rd3mWu4-L9k rwEsC2JaNYA mz1PUfmzPoM niLRnFP0laU
fantasy | unicorn mermaid mermicorn | 5pma2K5TFL0 vIETuue7LGY nDwTCbOsomw ejxquGbg1uY WLcJAm7ums8 Np7bCXYQVsY
fantasy | fairy princess | U8FccdlxcqI 7tQMXHXfogc hD8KjRUUyek D8mvT_enw_U GxtuZcv42Sk 4bBIw6KFiTY
fantasy | castle building | vNeB6Kpa3iM BAMNvehhmrA HDPtiGlm5CA Vl1nnW8tHmM gTZZp7lC5Ws gsrOwkae63w
fantasy | robot | 0HmjAVZpIzM kH8xmVM4pTw -tNuv72nBrc GIVZCUvI1kw z-gChGAc-MQ
people | face portrait head person proportions | 1kHzAh9sCH4 pKBmJsnIYfU iHda-Uuop6A 7PhV5uKVYDA IeFK6vFLu4o aF1HlchDmc8
people | eye eyes nose lips mouth face | NDU7al4AI-0 82Fc0FbMvDA hGubEJ-_vRc i1r3UZ4UB7I FOtdUqxAFGM
people | hand hands fingers | vUSWfeY7xAs rV368ZjJreE UrY42O7nGVY PltiS362DkE Of0bjlt10BQ
people | anime manga character person | F3v3lBEXP5g TL8eepnTygs -obVOxDarqw 7Slk95Odq4Y z-7V1JsLUyo
nature | rose flower | S2RPTySrIvs o9BKXYCW5Eg gNUrBWgjCjg r-IrsAnCzxU pQzC_M8LGqU TU-eUGbn7LU
nature | tree | dys-BPjhwDU VD4v3zdAtNw KDffFy2OCt0 i0NS74bI2-g DA_TNm_RBbI
nature | sunset landscape scenery mountain | 1zIFerS6pHQ iwYcqFiJ6QY Np8B7S4TrVA YogWzlXNZEw 1l2pV4Qt1AU
nature | sunset palm tree beach landscape | B_8YDSebFoE 9hvYmg7ghV8
go | car | pYeDfMyBPEI 38aaqQYbe9c XxZLkB6Lk1I oiq3Rgq1hZk 72tnep3fv0U
go | sports car race | sy2ACE7j0mc yk1X7wLAL6I dXVB6ZsN2Uw f2mUD6E2Ijg
go | ferrari sports car race | 1ONO4SezwgA
go | truck | HG8zfIkXQ5Y 1boqZDSkwOg jSYugARTojM ceTd4zX8oAU
go | rocket ship spaceship space | DQ0iEET_xAo NgZuKvHHBFQ 0y7Ot58W-As yRgeV8UQ4xw lz0F3mtqCjM lgFaLpdU2xo
sports | basketball player dunk | Gh3qZQeZQso
sports | basketball player dunk lebron james | lfj3oZSPRTk
sports | basketball player steph curry | y0jLRL6dWpY
sports | basketball player dunk anthony edwards | y0CXn2z41Zg
sports | football helmet | i6XIOalbgyA yODWuYkCjoE xiWH1oYoQy0 Mq0y6raXWc4
sports | football player | vS7CkYoXb-8
sports | soccer player ball football | ELQQOCZ7_O0 U7uxoT6lO6g Ftxn-qEig1Q AejpfioUzQc
sports | soccer player cristiano ronaldo football | ljoedu5A26c fQfAL9XO0nM
food | food kawaii cute | q66xRkf__4k F_Eexj5kyYI pBuAF-cv72U
food | food kawaii pizza ice cream watermelon | ralP3zpDqjc
food | food kawaii pizza coffee cheese | 50REPydNLyY
food | food kawaii pizza soda drink | NWsb9tJDblc
food | food kawaii pizza donut cookie snack | kcpECwa1DjA
holidays | christmas santa snowman tree | CPF0d1ynezg 8aEoZOO10no RIOqrsCSfmA
holidays | christmas winter | DIKr6okFA4c 2ucaAeQYdxk
holidays | christmas snowman | 4WV7xB-yG3E
holidays | christmas snowman tree | CwxHaQIhLTY
holidays | halloween pumpkin jack lantern | zI5TCEUfc6U fj-e-0mBpmc WxVmuwUBYdE JgT6p-Q8hdc Knwf-mh3Yio
skills | shading shade pencil | 225mwT-gGu8 3-d5SOKtrtQ vX4fsCWTs4o vMr6eimcolc nnN28vv-YPY MTesSsHbll4
skills | perspective | sZD8BjTK8dE bxLnPQDnA6w EfIGnwoVQCY H_N_NTBGW5U
skills | perspective street city | Y5j5r3yDd2I
skills | graffiti letters lettering 3d | ALAOglcOUCc A7RZqlBVZrA iSHN0JATCuA hOi-kzCcgXM Jr5Yp30skMI
`;

const jobs = PICKS.trim().split('\n').flatMap(line => {
  const [group, words, ids] = line.split('|').map(s => s.trim());
  return ids.split(/\s+/).map(id => ({ id, group, words }));
});

const seen = new Set(), found = [];
let failed = 0;
for (let i = 0; i < jobs.length; i += 6) {
  const batch = await Promise.all(jobs.slice(i, i + 6).map(async j => {
    if (seen.has(j.id)) { console.warn('listed twice:', j.id); return null; }
    seen.add(j.id);
    const url = 'https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + j.id);
    const res = await fetch(url);
    if ([400, 401, 403, 404].includes(res.status)) { console.warn(`dropped ${j.id} (${res.status}): ${j.words}`); return null; }
    if (!res.ok) { failed++; console.warn(`could not check ${j.id} (${res.status})`); return null; }
    const v = await res.json();
    return { ...j, title: v.title, by: v.author_name };
  }));
  found.push(...batch.filter(Boolean));
}
if (failed) { console.error(`${failed} videos could not be checked, so the library was left alone. Try again.`); process.exit(1); }

writeFileSync(new URL('../app/how-to-draw/library.js', import.meta.url),
  '// Made by server/build-draw-library.mjs. Edit the list there, not here.\nexport const LIBRARY = [\n'
  + found.map(v => '  ' + JSON.stringify(v)).join(',\n') + '\n];\n');
console.log(`${found.length} of ${jobs.length} videos kept`);
