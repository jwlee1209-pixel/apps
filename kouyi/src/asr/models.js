// 이 앱이 받아 쓰는 모형 파일들(빌드가 화면 코드의 받기 목록에 넣는다). dl 크기, sha 압축 푼 내용의 지문, at 주소(앞에서부터)
//  · ear 상대의 중국어를 듣는 인식기: X-ASR-zh-en, 문장 부호까지(Apache 2.0) · ko 중국어→영어→우리말 · zh 우리말→영어→중국어(Firefox Translations, MPL 2.0) · my 내 우리말을 듣는 인식기: icefall KsponSpeech zipformer(Apache 2.0)
//  · 주소에는 판(커밋)을 못 박는다: 받는 곳의 파일이 바뀌면 지문이 달라 쓰지 못하므로
//  · 영어→우리말(ke…kt)은 나란히 일본어의 목록(nihongo/src/js/53-kit.js)과 지문이 같다 → 그 앱들이 받아 둔 것이 있으면 다시 받지 않는다(시험이 지문을 견준다)
const HF = 'https://huggingface.co/', at = (repo, rev) => f => [`${HF}${repo}/resolve/${rev}/${f}`];
const xasr = at('csukuangfj2/sherpa-onnx-x-asr-zipformer-transducer-zh-en-punct-int8-2026-06-03', 'ce812cc05d858539a68dd42e86f4fd7a9ce1acf0');
const korean = at('k2-fsa/sherpa-onnx-zipformer-korean-2024-06-24', '4eecf29bd7799383116985ee57ec79239dbab8b4');
const moz = at('marcosremar2/firefox-translations-ucast-onnx', 'd707691b639524258251741d551bce12d51701e6');
const pair = (dir, ids, dls, shas) => ['encoder_model.int8.onnx', 'decoder_model_merged.int8.onnx', 'source.tsv', 'vocab.json', 'target_vocab.json'].map((f, i) => ({ id: ids[i], dl: dls[i], sha: shas[i], at: moz(dir + '/' + f) }));
const A = ['je', 'jd', 'js', 'jw', 'jt'], B = ['ke', 'kd', 'ks', 'kw', 'kt'];      // 번역 일꾼(nihongo/src/asr/mt-worker.js)이 부르는 이름: 첫째 번역기, 둘째 번역기
module.exports = {
  ear: [
    { id: 'enc', dl: 161744450, sha: 'fe0198b52626f2a1012ebb6d6a7259c5137c4c964f3a524135e353f4687b5d14', at: xasr('encoder-epoch-99-avg-1.int8.onnx') },
    { id: 'dec', dl: 11309084, sha: 'a9fe7c320337e6f510809c028a8accf074d45f42aab852e2d29830babc41a3f9', at: xasr('decoder-epoch-99-avg-1.onnx') },
    { id: 'join', dl: 2581422, sha: 'aedb7fa697b2ab43f20499826fff7c997eea7d67db77be97769aeeeb726e63b3', at: xasr('joiner-epoch-99-avg-1.int8.onnx') },
    { id: 'tok', dl: 58806, sha: 'b818a60878b9aae978cbb8ad594acbd403d76d1af2e31ef4197c84e2dbdba27c', at: xasr('tokens.txt') },
  ],
  ko: [
    ...pair('zh-en', A, [36593790, 56645463, 1869525, 1238174, 1238190], ['33b4341800a78031ecbedab7633e1a64050ed38d8d9267d597f411045bc08823', 'b9659afdb256f7de287ae4284a957d0264965d4e4b885866e0bf99a75d5f1379', 'b7e883f0b59de083de4ae4920371fd39bb217599e086d7a7526abe3a8eb24cc2', '553539308456273292525ac28dbc4405608739e3047986b408667884ccef751a', 'b394e5c3f59aad13404da5682c6ea048e8d0f8502891d08f35b4f9a0f2d76639']),
    ...pair('en-ko', B, [23135745, 33146027, 923824, 605802, 629881], ['2fafd012fdff22f0f07819a5c239331163fe21c8a03f16d4a91eeeb216a75e22', '4bb731df158b4488c01418460d70621bfafdce7f92994e5346b2ce763ed11ec3', 'd8d457f7f53c80fde5bf82075d6028cd04110467207e564e2b3334b9304d6aea', 'edcc93bf3217dc3f25c8ec1a2b18b468e1424adc465c8507d4ec199eeb8e7f19', '1faf8dbbb3775477d09890b6b87d8446cb764c8bfe2a02318960a92053cbdff9']),
  ],
  zh: [
    ...pair('ko-en', A, [36593791, 56645464, 1920162, 1288558, 1288574], ['f39fc4335025e07a75a431afc911b1ed270f123c6329e9fe14932a7c1c47c222', '91d25f7877eb1add2e65e92b098b2a4d8be389c65dbbe7c0b36d6b5aaf3f27ec', '05dabe93c653016efe90df60071971faddd08e499df09188d543d65d97a6c154', '983c460b6cd2c9e0f5a30c0aaf957f452f7892c965ea1703cb05ef3b85f146da', '97a1acc6f9abccd560a4fbe9ce5cb2c7279e59bfccce1699b41f8b8ecbad7e6b']),
    ...pair('en-zh', B, [23135745, 33146027, 939409, 621460, 586520], ['c17126cff9aef1d316b780f0beb5f8d45ac79aced0e4ce99e112e286619b2a0d', '2ef23c23e52739d009334af2678225b0908332619345f2ceeed75728e86abbf8', '8cd6b142d9be7d767ac618692d835dd7b59c09bea3461001a773ed117f23de03', '4ac4dc481c69876a816048496953b6c01e6d38fcd6da22f42e68543f08344b6c', '2e10b4b9a75e8955465cb8d9fe5d8d5ce2b49b99268a9dba85c60c321e385735']),
  ],
  my: [
    { id: 'enc', dl: 70784728, sha: '8b196d723421a0513c98ec25da2c43420c029e817f5e4a90b29ff80291c0af2b', at: korean('encoder-epoch-99-avg-1.int8.onnx') },
    { id: 'dec', dl: 2844692, sha: '2cc8c04ea080a657c18ebc59702e6b049cef08163eba5d68ac5bf707925cb0fb', at: korean('decoder-epoch-99-avg-1.int8.onnx') },
    { id: 'join', dl: 2581421, sha: 'eb654db1ea2cc9d63474855f65958b6059084692a9f2eb4f3812aceb1e416a20', at: korean('joiner-epoch-99-avg-1.int8.onnx') },
    { id: 'tok', dl: 60246, sha: '016bdf0965029263b7ad01b742366ee542ef0bef38261510e8176ff6f2e9e668', at: korean('tokens.txt') },
  ],
};
