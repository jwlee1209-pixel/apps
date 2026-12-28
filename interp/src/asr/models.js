// 앱 인식기·앱 번역기가 받아 쓰는 모형 파일들(빌드가 말마다 필요한 것만 골라 받기 목록에 넣는다). dl 크기, sha 내용의 지문, at 주소
//  · ear 외국어 인식기: Kroko ASR Community 의 스트리밍 zipformer(독일어·스페인어·불어·이탈리아어, CC BY-SA 4.0), spacewave 의 zipformer(인도네시아어, MIT)
//  · ko 외국어→영어→우리말, out 우리말→영어→외국어: 모질라 파이어폭스 번역(MPL 2.0)을 ONNX 로 바꾼 것. 인도네시아어→영어는 그 묶음에 없어 Helsinki-NLP 의 OPUS-MT(Apache 2.0)
//  · my 우리말 인식기는 중국어 통역의 것(kouyi/src/asr/models.js 의 my)
//  · 주소에는 판(커밋)을 못 박는다: 받는 곳의 파일이 바뀌면 지문이 달라 쓰지 못하므로. 바꿀 때는 판·크기·지문을 함께 고치고 시험을 다시 돌린다
//  · 영어→우리말, 우리말→영어는 중국어 통역·나란히 일본어의 것과 지문이 같다 → 그 앱들이 받아 둔 것이 있으면 다시 받지 않는다
const HF = 'https://huggingface.co/', at = (repo, rev) => f => [`${HF}${repo}/resolve/${rev}/${f}`];
// 인식기의 짜임: 일꾼의 KROKO 와 다른 곳만. low 큰 글자로만 적는 모형
const ARCH = {
  de: { layers: [2, 2, 3, 4, 3, 2], left: [128, 64, 32, 16, 32, 64] },
  es: { layers: [2, 2, 4, 5, 4, 2], dims: [192, 256, 512, 768, 512, 256] },
  fr: {},
  it: { layers: [2, 2, 4, 5, 4, 2], dims: [192, 256, 512, 768, 512, 256] },
  id: { T: 77, shift: 64, low: true },
};
const EAR = {
  de: ['csukuangfj/sherpa-onnx-streaming-zipformer-de-kroko-2025-08-06', '887db3d083240198c2d2b99fb66cfcfe6948ced8', [
    ['enc', 'encoder.onnx', 70091557, '6e83993d6967ec7a3498b055b7e85ace85b5d64d1b1e8773cb29a43a11f5edb5'],
    ['dec', 'decoder.onnx', 617489, '94a29592b403c53fa2231b478637da1ab4abcef7f5e46e432098416a4a3ed562'],
    ['join', 'joiner.onnx', 336817, '28356bff070aea51ab1d725a3278e81d19f9300f860d3248a7014292264df15a'],
    ['tok', 'tokens.txt', 5606, '86e8370994ff2c01149ba8c4f8709aa93cdc18914b27a717e291e96faf39a6eb']]],
  es: ['csukuangfj/sherpa-onnx-streaming-zipformer-es-kroko-2025-08-06', '20cf7a4921613397841d31168796cade5b866585', [
    ['enc', 'encoder.onnx', 154878102, '2d9f5ef87d1a5257f8a6687e21501c56f3aa2fcbfcfab9364dcc4ce4e06ae81b'],
    ['dec', 'decoder.onnx', 617488, 'd4ce176b94b25f7acc88717bc3f704fcf5d6e131aaac2e0cabab3885541181ee'],
    ['join', 'joiner.onnx', 336817, 'dae35df88d676e320fcdb99217328e66dcf722bf11b0f2459e14ddb5b982ded5'],
    ['tok', 'tokens.txt', 6385, '1be5e0a58e05d06d327df4c6b7b5e4f8aba01da6981eb016fcaceafc6a56680f']]],
  fr: ['csukuangfj/sherpa-onnx-streaming-zipformer-fr-kroko-2025-08-06', '08b84b7b7cf519be9817e9c16919d96a7a8bad91', [
    ['enc', 'encoder.onnx', 70092599, 'e02facae1daf6f1f13da67ea3ace7c722516d0868d1768d78c0580bc22cc0c5b'],
    ['dec', 'decoder.onnx', 617488, '6aed547570e3ab5afc05429a017cedd3a056c16df3baa5703f02461cefa25bac'],
    ['join', 'joiner.onnx', 336817, 'a51eec759bcdcaae2614686fa2a8b57417b2d420dd55a5a5558b388d35a9b2b6'],
    ['tok', 'tokens.txt', 5415, 'fedfb9c844bfb2bf14171f8184863e3d617b815a8667bdd9fc9a3149fde73298']]],
  it: ['kouhxp/sherpa-onnx-streaming-zipformer-it-kroko', 'e748910dbe2c46e7ec225ce3fe6b150ce1f66ba7', [
    ['enc', 'encoder.onnx', 154878660, '81c436e4f1cc381276859c858e3e881e382d0e0ca77a21bea1fde74c1275f6b2'],
    ['dec', 'decoder.onnx', 617488, 'f9c8093a12cb93b14e82f9205f1c4f57cb19143e0cca0079c6770c717611961c'],
    ['join', 'joiner.onnx', 336817, '3056ae55986ba4fb6203599baaeebb5f7eeb776798c3146df3bf76a198d172a9'],
    ['tok', 'tokens.txt', 6111, '6a6978f5b7c11e5e21102fae7e41b2eb4d4ae2f980f75029804f7083935e0acd']]],
  id: ['spacewave/sherpa-onnx-streaming-zipformer2-id', '4e5a13cbe3e9cd4e3775447d86178ef51759096f', [
    ['enc', 'encoder-iter-100000-avg-15-chunk-32-left-256.int8.onnx', 70103186, '3a6f85f5d199ad0d495562988af017a75d4ae81b51126db240d959b065d6eaad'],
    ['dec', 'decoder-iter-100000-avg-15-chunk-32-left-256.int8.onnx', 540688, '6544848ca80b557ec3c8569169522dc6243b5bc9b296ea73791728510caacb4a'],
    ['join', 'joiner-iter-100000-avg-15-chunk-32-left-256.int8.onnx', 259417, '4b89d96292460a92dedcb39e0b17904f10dbad335a8ab11015e567b4864102e0'],
    ['tok', 'tokens.txt', 5403, 'f0b6f5bf602d96f60d79bb17192c51eeffb6189250f132b1dfdf72b130d66968']]],
};
const moz = at('marcosremar2/firefox-translations-ucast-onnx', 'd707691b639524258251741d551bce12d51701e6');
const MOZ = {      // 짝: [크기 다섯, 지문 다섯]
  'de-en': [[23135744, 33146026, 942592, 624588, 624604], ['542767922c0a718c6cc2cf78716f8075bcc0c1d3e97722a29c49d546eb5e1c76', 'c247e3b4348f110290bf8fff8fbf1dde105caa488ee9ca0d2f989a8b4f97ae70', '24df0e588b41fe5637878cb4e92d655b2a6555312cfb1fae769fa95fa15becab', '7a5940a312d2fb9a9374d56b9d4e49555dd0201776cd3f4532b33b100a17d6a9', '7a7cf82f5c4a468979fd0d789e22a20912bf726325571656fc843bf427e0ecce']],
  'es-en': [[23135744, 33146026, 980602, 630572, 630588], ['23823ab989573a3310c39089693db154cc04423d89834b46d9d0f6ee0c32198f', 'cbe5b769469512b88ce66509eca40f5362c39cf2cb27bcd247cf88a0b2af82a1', '38e0223adfbae8f111c64a02c5146b881cef5e663d0b91d29abbe999a97fc3be', 'bf15e739576359644e09510b3a4ec8fc8d7dc6d74ed0f3bfd5c75fa9129194a6', '00c1c4fe3b7ffea61f831a418d925b4b11ac79aa76e949738c8e2d8bae5edefa']],
  'fr-en': [[23135744, 33146026, 979031, 628922, 628938], ['e9a23eff9791d78be894440e7fd6ecf2c2b413a883e0c2c2a3efc9591241de93', '96739a099351e9cf36cf14f3a31dfce578e1952e52df4a75c102bcbe174c4383', '6a7a3f7734f558c2bd4c9f3d713a1f33b9133530e8127a5ca0ec1faa140b980a', '791bb4d5b762704153f6d94d0f761df016214671e5a8ed2c5746a1835594d07b', '7ca1f9753866c3778c9b3c29df5b63ba5962331a9133578f81320825b37969d6']],
  'it-en': [[23135744, 33146026, 977189, 627242, 627258], ['21ce7a3e1c983ad4a80c1bca49411866909e445acddaf9f9820cb98910030046', '4249f75ec859c564144c99bc9827edb2828d85cc8738a407a8e22b827537f6a8', '446789dde6b04adb9374ce6d35d14deb7deb511f3d2f6835e17c5883af9c7687', '31c1b6b25e4e6b68e410eee916aba8ec53e29bdc0f173566471d1d0ded3ce884', '46bd55fe1801b4de79aab2ba26b4601d4817b4a6547276139eae897fd960042c']],
  'en-de': [[23135745, 33146027, 942592, 624588, 624604], ['84dcfc47d34b9649d1a6fd294576e978bb9ba4f2b12780deb36b60bd689f803d', '14e5d2b597593bb9a264a43ee75cf731a074eb96441e7c89bfe68f49a5eec3dc', '24df0e588b41fe5637878cb4e92d655b2a6555312cfb1fae769fa95fa15becab', '7a5940a312d2fb9a9374d56b9d4e49555dd0201776cd3f4532b33b100a17d6a9', '7a7cf82f5c4a468979fd0d789e22a20912bf726325571656fc843bf427e0ecce']],
  'en-es': [[23135745, 33146027, 948604, 630572, 630588], ['57a76352f7d9d476f32937c212c0fd9b0f0376ec4329f1941a67a7e91de22918', '9738584566d768d37d843712e1a221fa7aea6875fba47f74f6a8026839cfd668', 'eca2a82611427fe9a372c3bd5f05d318f91e7594259fdc1095daa57d903bc8bf', 'bf15e739576359644e09510b3a4ec8fc8d7dc6d74ed0f3bfd5c75fa9129194a6', '00c1c4fe3b7ffea61f831a418d925b4b11ac79aa76e949738c8e2d8bae5edefa']],
  'en-fr': [[23135744, 33146026, 979031, 628922, 628938], ['fef7c752aa30848036af36e47c05f1cecc9e7baba484a48a8f90b04c7c4f7cc5', 'e790b008c0be64300404fe1306aca3b5be357a0bf7494a16e5f65ef6eaaac593', '6a7a3f7734f558c2bd4c9f3d713a1f33b9133530e8127a5ca0ec1faa140b980a', '791bb4d5b762704153f6d94d0f761df016214671e5a8ed2c5746a1835594d07b', '7ca1f9753866c3778c9b3c29df5b63ba5962331a9133578f81320825b37969d6']],
  'en-it': [[23135745, 33146027, 977189, 627242, 627258], ['b67e7083c71210408fcec73d14f13725009c6ec707482287b4509170b9b92020', '1a3c56785fa82ac50aa6f368aef1f38f8cd234e61b83c4a99e903e2a2cc7efbb', '446789dde6b04adb9374ce6d35d14deb7deb511f3d2f6835e17c5883af9c7687', '31c1b6b25e4e6b68e410eee916aba8ec53e29bdc0f173566471d1d0ded3ce884', '46bd55fe1801b4de79aab2ba26b4601d4817b4a6547276139eae897fd960042c']],
  'en-id': [[14925047, 18681125, 905593, 587737, 587753], ['b7e0b57092ecd3a06cb8ce40ffb5fafde8042e0e069bb884dd49ff2fe5f19e14', '946a4ff18d4c01247f345367ba1043580ecc590fab431da41a1270c0b3631273', 'eef3ca54e1dff61510926b8e9b1cf1b740c36c3813c8de4191c10aa6476f1dbf', 'beaceeb07d75486e0feee077583c81734ee3df0b0c72abe83caf8e01e0b541b3', 'e75c3f3eb3c1d0db724ef3de5d9fd0a1a73893ef60946d16c3526b212759ab15']],
  'en-ko': [[23135745, 33146027, 923824, 605802, 629881], ['2fafd012fdff22f0f07819a5c239331163fe21c8a03f16d4a91eeeb216a75e22', '4bb731df158b4488c01418460d70621bfafdce7f92994e5346b2ce763ed11ec3', 'd8d457f7f53c80fde5bf82075d6028cd04110467207e564e2b3334b9304d6aea', 'edcc93bf3217dc3f25c8ec1a2b18b468e1424adc465c8507d4ec199eeb8e7f19', '1faf8dbbb3775477d09890b6b87d8446cb764c8bfe2a02318960a92053cbdff9']],
  'ko-en': [[36593791, 56645464, 1920162, 1288558, 1288574], ['f39fc4335025e07a75a431afc911b1ed270f123c6329e9fe14932a7c1c47c222', '91d25f7877eb1add2e65e92b098b2a4d8be389c65dbbe7c0b36d6b5aaf3f27ec', '05dabe93c653016efe90df60071971faddd08e499df09188d543d65d97a6c154', '983c460b6cd2c9e0f5a30c0aaf957f452f7892c965ea1703cb05ef3b85f146da', '97a1acc6f9abccd560a4fbe9ce5cb2c7279e59bfccce1699b41f8b8ecbad7e6b']],
};
const opus = at('Xenova/opus-mt-id-en', 'c38ef36c843b71177da903442835c3c870975fd6');
const OPUS = [
  { id: 'je', dl: 47674782, sha: 'c5ab889ecf81e120e53f0f39800c0609d8d77b6c4a32212d73a85e3cfeb66293', at: opus('onnx/encoder_model_quantized.onnx') },
  { id: 'jd', dl: 54947024, sha: 'd65eeab370c2873bdf22a7b2b311f0f636aa693b8edd55c60b6b1db8473268dd', at: opus('onnx/decoder_model_merged_quantized.onnx') },
  { id: 'js', dl: 800687, sha: '2a8fefe71c7f26cb0c6aa1b9f0cc0f8d18006b20fe41c547af7f25b9c8333465', at: opus('source.spm') },
  { id: 'jw', dl: 1366984, sha: 'cda834905a5d478c54a73abc98cc9155dc58217baa130cdf165411265b760d6b', at: opus('vocab.json') },
];
const A = ['je', 'jd', 'js', 'jw', 'jt'], B = ['ke', 'kd', 'ks', 'kw', 'kt'];      // 번역 일꾼이 부르는 이름: 첫째 번역기, 둘째 번역기
const pair = (dir, ids) => ['encoder_model.int8.onnx', 'decoder_model_merged.int8.onnx', 'source.tsv', 'vocab.json', 'target_vocab.json'].map((f, i) => ({ id: ids[i], dl: MOZ[dir][0][i], sha: MOZ[dir][1][i], at: moz(dir + '/' + f) }));
const my = require('../../../kouyi/src/asr/models.js').my;
const modelsOf = l => ({ ear: EAR[l][2].map(([id, f, dl, sha]) => ({ id, dl, sha, at: at(EAR[l][0], EAR[l][1])(f) })), ko: [...(l === 'id' ? OPUS : pair(l + '-en', A)), ...pair('en-ko', B)], out: [...pair('ko-en', A), ...pair('en-' + l, B)], my });
module.exports = { ARCH, modelsOf };
