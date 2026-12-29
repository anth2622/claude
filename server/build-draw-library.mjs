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
snoopy | snoopy santa hat christmas costume outfit | P5bgHAJojNE _wyZgnC2OnQ cmh-vPo-Fh8
snoopy | snoopy christmas santa holiday | EUsdnVeBxhM o7WI37imDas GHCoS0gBuG0 Avhcu9DP8uE 7EvOJCcaZlw Wi3MMjiQcTY HrqxpiP7bD0 jYNGcniRo6U 8mZsYKIaBdA PUN0uUxZvjE
snoopy | snoopy christmas tree | pZryWzDDFfU EPbwTm1KcLo
snoopy | snoopy woodstock christmas | wkLFIft9R10 TRDTCokcWAY
snoopy | charlie brown christmas tree peanuts | -eLNjeTXb_Y
snoopy | snoopy cowboy sheriff hat western costume outfit | LBLD4Qe1Fv4
snoopy | snoopy vampire dracula cape halloween costume outfit | 1A81h5YbaAM
snoopy | snoopy witch hat halloween costume outfit | eCqnmwuZQ2Q
snoopy | snoopy halloween | Q2Vjkh_O0Ds
snoopy | great pumpkin patch halloween charlie brown linus peanuts | lYR26pm258w
snoopy | snoopy red baron flying ace pilot plane costume outfit | 4XHdNRHwLlM
snoopy | snoopy joe cool sunglasses costume outfit | akOYDNv4zHE mvQ7uoaPCyQ Xfp4CctNZg8
snoopy | snoopy ice skating skates winter snow | sBTPEoK1nRo
snoopy | snoopy winter snow scarf hat | kR0Jl5H0QOs PhbCjTKisik
snoopy | snoopy baseball sports | QfbJ-8lpnwU
snoopy | charlie brown baseball sports peanuts | sc2PpCHOdpE
snoopy | snoopy autumn fall leaves leaf | Z384qffkK7Q 6b1oCzujQUA
snoopy | snoopy thanksgiving turkey | NnzCYtANcbs VrIBw3GCUoU
snoopy | snoopy easter bunny egg | h-vG4smC-XQ
snoopy | snoopy chinese lunar new year | nT0-VSbGgw4
snoopy | snoopy flower spring garden | gQn_yHpYnw8 xts_wYcp8Zg oIUO3bBYdho
snoopy | snoopy flower pot spring garden | q0AWVZPs9sM
snoopy | snoopy flower bouquet spring | OEn7SyY7h7k
snoopy | snoopy ice cream food summer | j3k1-Kl4pKg
snoopy | snoopy dance dancing happy | yGfuCJS9DqA o5nu4S_sXwE FGsz4ssPMLo AaLp2Bmc-lE Ng1DuKIRUXY
snoopy | snoopy sleeping sleepy asleep nap bed | zrEEZGcJzu4 6N3M-a-jw1A ciNX0ZWmAas 0GT-OYHPETg
snoopy | snoopy lying down nap | 8dFd63wUTyA
snoopy | snoopy doghouse house | 3cPWDvCiqhg mM88nUk7ol8
snoopy | snoopy heart valentine love | zE5WJfqNBVE Y_iHDhDVLUs pmEnUzHaeAI lMd6xGIm_jA O8m1TYB7s4Y kOYbfV7iFgg yfGX8RfA8g8 GDVY9lU_G4M CUo5nVX4AJQ BDnNO9-pY0Y 0AD7PY_8cZQ
snoopy | snoopy heart balloon valentine | ISQ74sL1XSE
snoopy | snoopy woodstock heart valentine | qgnCCs0sDFo
snoopy | snoopy charlie brown heart valentine | jQYkTHYZ0mk
snoopy | snoopy woodstock | 7AYzk7-rfJI cXFCvQVGrxg 3FxMymQUnGU xKepELteJKk eWBxuXnpffM g1eHT7VAr_w 5Or5CDK5j0g Yroxwp2w0u0 BwPsi1PBf24 RNNeIPPv44U
snoopy | woodstock backpack hiking peanuts bird | uB0q_Dpxeuc
snoopy | woodstock peanuts bird | Xcdi9RijjrI CI-er4D-kew -01rouA4Suw
snoopy | snoopy charlie brown hug hugging | Fzj2YiczREg PlyiqErKUk0
snoopy | snoopy charlie brown peanuts | VcXkOtgTobg jCaDgADqoSk LUyWtGltpew eOson8Ge2Ik uvK4e8w3MTw VWx5qHZftSg
snoopy | snoopy peanuts | dQ2vZMP3AXg LVIlTqIdcmE bhcxMrP4Ulg UF5tvP85DS4 c72wckxANs8 EHMb8P0oARE jx2eIG8dS40 Sy-jWxAHutw
snoopy | charlie brown peanuts | RI9XG8MVaqc IcAqXRa2g6I -Yc5-uonFrE PCtR5p0mm7E DfgaSWnoVTY pgSDCTsNBkE a81Wj-_yoWY 7FS_oyP4Q0Y wMfwsTyBRfA anq4qY2XCvk okhVxgn2Juk TuhWHCvPRpo daHBgZm89Ik J8U-V_iuqv4 -krzBuRgHMc 4IkESwCA2Ic f1xvESIP9ps fuE-nQgHCrQ gi1Qt84MBi8 Ovphkuiy2zo 6tlf5XedVhY 5kgWxl_jtzI ouqKaLYMwbI Uwbj0eJKEwY sg30SlDQfrM dS0vUbWdNxg IaIxeZ2IERE v63bc1jQSvk NTBatB3DEYM 617X2P5VnGg
snoopy | charlie brown speed drawing peanuts | 2KhLWMatQFM NFacdhciiwk M-Lz7tE51IU
snoopy | charlie brown painting paint peanuts | MVI1YTN_2as K4AXVyWywms 75oQ8DmFrtA yLU5pd4giqU
snoopy | charlie brown pixel art peanuts | xTGlqVuPSLM
snoopy | snoopy charlie brown pixel art peanuts | nOajlz4_cdk
snoopy | charlie brown christmas peanuts | 48P3mctsNqE 87N8NUj8NpY uxcrtMXuFRQ icbTv4nXqlg -3G_QbAZP3E uaIXvw7_Njw
snoopy | charlie brown christmas tree peanuts | 06H8JgF6MiE
snoopy | charlie brown christmas painting paint peanuts | 1gX8bjfwRM8
snoopy | charlie brown christmas tree painting paint peanuts | OvkiaNq-MGA Gzb0_-1737Q
snoopy | snoopy charlie brown christmas peanuts | O-UmQHqeAIA
snoopy | charlie brown christmas gang speed drawing peanuts | -pIS0F5qv1o
snoopy | charlie brown ghost halloween outfit costume peanuts | gdeSIcJqV9o NKPqlRzOZSo TbaNHu5InCE
snoopy | charlie brown linus great pumpkin halloween peanuts | Upk_1qSiR9o
snoopy | charlie brown thanksgiving pastel gang peanuts | KQjibgzaG2w
snoopy | snoopy charlie brown peanuts | 9lJyWEDVUhM jTSZ8e0lJkg fCLYhSZC0oA PDYqF-y3no8 KnyF8T761KE gGZFGImHsBA bl4zLfpQIu8
snoopy | snoopy charlie brown pastel peanuts | rjX1nU1nlUU
snoopy | snoopy woodstock charlie brown gang peanuts | JaIgge4YP1U
snoopy | woodstock peanuts bird | rgi7FItHZDo 50vLJxl25N8 meLGFHgCwjk zhBzhVO3u0Q WZ1-C2XDJQY x1uokFD1EVE aCeczy6Ab84 bmGrWLRc34g I45wP_P-dxw PsTdLwVhkwc utLTGdMn4qM I8goGC27GwY -FWcJptjC5M R3nv0JG1pDU YCuBK0DZr44 HCJQ2JE59Ug
snoopy | woodstock bicycle bike riding peanuts bird | Ta1i_iHerAU ipT2YQQDCd0
snoopy | woodstock backpack hiking peanuts bird | URuJJAjWZQI
snoopy | woodstock pixel art peanuts bird | zk4b9-esZqI vkQvXe7iksc
snoopy | snoopy woodstock | TqyNtcUxkLc uHwU2bRYtso bQTaYTgK7K8 0yG8g2lXWuQ 43buEPCuqAI ax2G4LwbUnA
snoopy | snoopy woodstock birdbath ice winter snow | UU8Z0FMBSJU
snoopy | snoopy woodstock pixel art | B-cdHWt8_Co
snoopy | snoopy woodstock watercolor painting paint | QBn4ueu_qLQ
snoopy | snoopy woodstock christmas | O7_nUWPGQPc
snoopy | snoopy woodstock christmas coloring | BpVipuDGJa8
snoopy | snoopy woodstock halloween coloring | Gzjbi1TMoZs
snoopy | snoopy woodstock halloween wizard outfit costume coloring | TsfDCSuLuFk
snoopy | snoopy woodstock thanksgiving pilgrim outfit costume | 88UGpBaj47Y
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

// English names for tutorials whose own titles aren't in English. The drawing is easy to follow without the words.
const NAMES = {
  'cmh-vPo-Fh8': 'Snoopy in a Christmas hat (in Spanish)', PhbCjTKisik: 'Winter Snoopy step by step (in Spanish)',
  'QfbJ-8lpnwU': 'Snoopy playing baseball (in Japanese)', sc2PpCHOdpE: 'Charlie Brown playing baseball (in Japanese)',
  'j3k1-Kl4pKg': 'Snoopy eating ice cream (in Japanese)', '0GT-OYHPETg': 'Snoopy asleep on his tummy (in Japanese)',
  '8dFd63wUTyA': 'Snoopy lying down (in French)', mM88nUk7ol8: 'Snoopy on top of his doghouse (in Portuguese)',
  Y_iHDhDVLUs: 'Snoopy with a heart (in Spanish)', pmEnUzHaeAI: 'Valentine Snoopy in markers (in Spanish)',
  yfGX8RfA8g8: 'Kawaii Snoopy in love (in Spanish)', BwPsi1PBf24: 'Snoopy and Woodstock, very easy (in Portuguese)',
  RNNeIPPv44U: 'Woodstock and Snoopy (in Japanese)', uB0q_Dpxeuc: 'Woodstock wearing a backpack (in Japanese)',
  '-01rouA4Suw': 'Easy Woodstock, explained slowly (in Japanese)', PlyiqErKUk0: 'Snoopy hugging Charlie Brown (in Japanese)',
  'IaIxeZ2IERE': 'Charlie Brown step by step (in Spanish)',
  'v63bc1jQSvk': 'Charlie Brown, quick and easy (in Spanish)',
  'NTBatB3DEYM': 'Charlie Brown, drawn slowly (in Japanese)',
  '617X2P5VnGg': 'Easy Charlie Brown, explained slowly (in Japanese)',
  'nOajlz4_cdk': 'Charlie Brown and Snoopy in pixel art (in Japanese)',
  'fCLYhSZC0oA': 'Snoopy and Charlie Brown characters (in Spanish)',
  'PDYqF-y3no8': 'Charlie Brown and Snoopy, short version (in Korean)',
  'KnyF8T761KE': 'Snoopy and Charlie Brown, draw along (in Korean)',
  'gGZFGImHsBA': 'Snoopy and Charlie Brown (in Korean)',
  'bl4zLfpQIu8': 'Snoopy and Charlie Brown, draw and color (in Korean)',
  'rjX1nU1nlUU': 'Snoopy and Charlie Brown in oil pastel (in Korean)',
  'JaIgge4YP1U': 'Charlie Brown, Snoopy and Woodstock (in Portuguese)',
  'R3nv0JG1pDU': 'Woodstock step by step (in Spanish)',
  'YCuBK0DZr44': 'How to draw Woodstock (in Portuguese)',
  'HCJQ2JE59Ug': 'How to draw Woodstock, from Rádio Comercial (in Portuguese)',
  'Ta1i_iHerAU': 'Woodstock riding a bicycle, drawn slowly (in Japanese)',
  'ipT2YQQDCd0': 'Woodstock riding a bicycle (in Japanese)',
  'URuJJAjWZQI': 'Woodstock wearing a backpack, quicker version (in Japanese)',
  'zk4b9-esZqI': 'Woodstock in pixel art (in Spanish)',
  'vkQvXe7iksc': 'Painting Woodstock in pixel art (in Spanish)',
  '0yG8g2lXWuQ': 'Snoopy with Woodstock, draw and color (in Spanish)',
  '43buEPCuqAI': 'Woodstock and Snoopy, quicker version (in Japanese)',
  'ax2G4LwbUnA': 'Snoopy and Woodstock, draw and color (in Korean)',
};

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
    return { ...j, title: NAMES[j.id] || v.title, by: v.author_name };
  }));
  found.push(...batch.filter(Boolean));
}
if (failed) { console.error(`${failed} videos could not be checked, so the library was left alone. Try again.`); process.exit(1); }

writeFileSync(new URL('../app/how-to-draw/library.js', import.meta.url),
  '// Made by server/build-draw-library.mjs. Edit the list there, not here.\nexport const LIBRARY = [\n'
  + found.map(v => '  ' + JSON.stringify(v)).join(',\n') + '\n];\n');
console.log(`${found.length} of ${jobs.length} videos kept`);
