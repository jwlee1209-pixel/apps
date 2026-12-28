// 화면 시험에 쓰는 말마다의 대본(모두 지어낸 것). hear 인식기가 주는 글(부호 없음), fo 다듬은 글, r 답 넷 [꼬리표, 외국어, 우리말]
//  ask 물음 · price 수가 든 말 · know 사전에 있는 말 · horse 말 이야기 · flow 계속 듣기에서 이어 하는 말(문장 셋) · mine 우리말로 말한 것과 사전에 있는 외국어 · type 고를 답
const V = (name, lang, uri, local = true) => ({ name, lang, voiceURI: uri || name, localService: local, default: false });
const KO = { name: 'Yuna', lang: 'ko-KR', voiceURI: 'Yuna', localService: true, default: true }, EN = V('Samantha', 'en-US');
const any = (yes, no, more, wait) => [['네', yes, '네, 그럼요.'], ['아니요', no, '아니요, 그렇지 않아요.'], ['되묻기', more, '조금 더 자세히 말씀해 주시겠어요?'], ['잠깐', wait, '잠깐만 기다려 주세요.']];
module.exports = {
  de: {
    voices: [KO, V('Eddy (Deutsch (Deutschland))', 'de-DE', 'Eddy'), V('Anna', 'de-AT', 'AnnaAT'), V('Google Deutsch', 'de-DE', 'Google de', false), V('Anna', 'de-DE', 'Anna'), EN], best: 'Google Deutsch',
    ask: { hear: 'wohin möchten Sie heute fahren', fo: 'Wohin möchten Sie heute fahren?', ko: '오늘은 어디로 가실 예정인가요?', r: [['시내', 'Ich möchte ins Zentrum.', '시내에 가려고요.'], ['목장', 'Ich fahre zu einem Gestüt.', '목장에 갈 예정이에요.'], ['미정', 'Das weiß ich noch nicht.', '아직 정하지 않았어요.'], ['추천', 'Haben Sie eine Empfehlung?', '추천해 주실 곳이 있나요?']] },
    price: { hear: 'das kostet vierhundertfünfzigtausend Euro bitte zahlen Sie bis fünfzehn Uhr dreißig', fo: 'Das kostet 450.000 Euro. Bitte zahlen Sie bis 15:30 Uhr.', ko: '45만 유로입니다. 오후 3시 30분까지 내 주세요.', r: [['세금', 'Ist die Steuer enthalten?', '세금이 들어 있나요?'], ['시간', 'Ich brauche etwas Zeit.', '시간이 조금 필요해요.'], ['네', 'Ja, gern.', '네, 그러죠.'], ['비싸요', 'Das ist zu teuer.', '너무 비싸요.']], chips: ['450,000유로', '15시 30분(오후 3시 30분)'] },
    know: { hear: 'haben Sie reserviert', fo: 'Haben Sie reserviert?', ko: '예약하셨어요?' }, horse: { hear: 'die Stute ist tragend', fo: 'Die Stute ist tragend.' },
    flow: ['Guten Tag und herzlich willkommen.', 'Wir beginnen um neun Uhr mit der Führung.', 'Haben Sie noch Fragen?'], long: 'heute zeigen wir Ihnen zuerst die Ställe und danach gehen wir zusammen auf die Weide weil dort die jungen Pferde stehen und Sie können gerne Fotos machen',
    mine: { ko: '화장실 어디예요?', fo: 'Wo ist die Toilette?' }, said: 'Morgen passt es leider nicht. Geht es an einem anderen Tag?', odd: 'xqzt',
    want: [['짧게', 'Morgen geht es nicht.', '내일은 안 돼요.'], ['공손하게', 'Es tut mir leid, morgen passt es leider nicht.', '죄송하지만 내일은 어렵습니다.'], ['자세히', 'Morgen habe ich einen Termin. Geht es an einem anderen Tag?', '내일은 약속이 있어요. 다른 날은 어떠세요?']],
    more: [['차근차근', 'Können wir das Schritt für Schritt durchgehen?', '하나씩 볼까요?'], ['고마움', 'Danke, dass Sie warten.', '기다려 주셔서 감사합니다.'], ['전화', 'Ich rufe Sie später an.', '나중에 전화드릴게요.']],
    any: any('Ja, natürlich.', 'Nein, das glaube ich nicht.', 'Können Sie das genauer erklären?', 'Einen Moment, bitte.'), term: 'Decktaxe=교배료', name: 'Köln',
  },
  es: {
    voices: [KO, V('Eddy (español (España))', 'es-ES', 'Eddy'), V('Paulina', 'es-MX'), V('Google español', 'es-ES', 'Google es', false), V('Mónica', 'es-ES'), EN], best: 'Google español',
    ask: { hear: 'adónde quiere ir hoy', fo: '¿Adónde quiere ir hoy?', ko: '오늘은 어디로 가실 예정인가요?', r: [['시내', 'Quiero ir al centro.', '시내에 가려고요.'], ['목장', 'Voy a una yeguada.', '목장에 갈 예정이에요.'], ['미정', 'Todavía no lo sé.', '아직 정하지 않았어요.'], ['추천', '¿Me recomienda algo?', '추천해 주실 곳이 있나요?']] },
    price: { hear: 'son cuatrocientos cincuenta mil euros pague antes de las tres y media', fo: 'Son 450.000 euros. Pague antes de las 3 y media.', ko: '45만 유로입니다. 3시 30분까지 내 주세요.', r: [['세금', '¿Incluye los impuestos?', '세금이 들어 있나요?'], ['시간', 'Necesito un poco de tiempo.', '시간이 조금 필요해요.'], ['네', 'Sí, de acuerdo.', '네, 그러죠.'], ['비싸요', 'Es demasiado caro.', '너무 비싸요.']], chips: ['450,000유로', '3시 30분'] },
    know: { hear: 'tiene reserva', fo: '¿Tiene reserva?', ko: '예약하셨어요?' }, horse: { hear: 'la yegua está preñada', fo: 'La yegua está preñada.' },
    flow: ['Buenos días y bienvenidos a todos.', 'Empezamos la visita a las nueve.', '¿Tienen alguna pregunta?'], long: 'hoy les enseñamos primero las cuadras y después vamos juntos al prado porque allí están los caballos jóvenes y pueden hacer todas las fotos que quieran',
    mine: { ko: '화장실 어디예요?', fo: '¿Dónde está el baño?' }, said: 'Mañana no me viene bien. ¿Puede ser otro día?', odd: 'xqzt',
    want: [['짧게', 'Mañana no puedo.', '내일은 안 돼요.'], ['공손하게', 'Lo siento, mañana no me viene bien.', '죄송하지만 내일은 어렵습니다.'], ['자세히', 'Mañana tengo una cita. ¿Puede ser otro día?', '내일은 약속이 있어요. 다른 날은 어떠세요?']],
    more: [['차근차근', '¿Podemos verlo paso a paso?', '하나씩 볼까요?'], ['고마움', 'Gracias por esperar.', '기다려 주셔서 감사합니다.'], ['전화', 'Le llamo más tarde.', '나중에 전화드릴게요.']],
    any: any('Sí, claro.', 'No, no lo creo.', '¿Me lo puede explicar mejor?', 'Un momento, por favor.'), term: 'cubrición=교배', name: 'Sevilla',
  },
  fr: {
    voices: [KO, V('Eddy (français (France))', 'fr-FR', 'Eddy'), V('Amélie', 'fr-CA'), V('Google français', 'fr-FR', 'Google fr', false), V('Thomas', 'fr-FR'), EN], best: 'Google français',
    ask: { hear: 'où voulez-vous aller aujourd’hui', fo: 'Où voulez-vous aller aujourd’hui ?', ko: '오늘은 어디로 가실 예정인가요?', r: [['시내', 'Je voudrais aller au centre.', '시내에 가려고요.'], ['목장', 'Je vais dans un haras.', '목장에 갈 예정이에요.'], ['미정', 'Je ne sais pas encore.', '아직 정하지 않았어요.'], ['추천', 'Vous me conseillez quelque chose ?', '추천해 주실 곳이 있나요?']] },
    price: { hear: 'ça fait quatre cent cinquante mille euros payez avant quinze heures trente', fo: 'Ça fait 450 000 euros. Payez avant 15h30.', ko: '45만 유로입니다. 오후 3시 30분까지 내 주세요.', r: [['세금', 'Les taxes sont comprises ?', '세금이 들어 있나요?'], ['시간', 'Il me faut un peu de temps.', '시간이 조금 필요해요.'], ['네', 'Oui, d’accord.', '네, 그러죠.'], ['비싸요', 'C’est trop cher.', '너무 비싸요.']], chips: ['450,000유로', '15시 30분(오후 3시 30분)'] },
    know: { hear: 'vous avez réservé', fo: 'Vous avez réservé ?', ko: '예약하셨어요?' }, horse: { hear: 'la jument est pleine', fo: 'La jument est pleine.' },
    flow: ['Bonjour et bienvenue à tous.', 'Nous commençons la visite à neuf heures.', 'Vous avez des questions ?'], long: 'aujourd’hui nous vous montrons d’abord les écuries et ensuite nous allons ensemble dans le pré parce que les jeunes chevaux sont là-bas et vous pouvez prendre des photos',
    mine: { ko: '화장실 어디예요?', fo: 'Où sont les toilettes ?' }, said: 'Demain ne me convient pas. Un autre jour serait possible ?', odd: 'xqzt',
    want: [['짧게', 'Demain, ce n’est pas possible.', '내일은 안 돼요.'], ['공손하게', 'Je suis désolé, demain ne me convient pas.', '죄송하지만 내일은 어렵습니다.'], ['자세히', 'Demain, j’ai un rendez-vous. Un autre jour serait possible ?', '내일은 약속이 있어요. 다른 날은 어떠세요?']],
    more: [['차근차근', 'On peut voir ça étape par étape ?', '하나씩 볼까요?'], ['고마움', 'Merci de patienter.', '기다려 주셔서 감사합니다.'], ['전화', 'Je vous rappelle plus tard.', '나중에 전화드릴게요.']],
    any: any('Oui, bien sûr.', 'Non, je ne crois pas.', 'Vous pouvez m’expliquer un peu plus ?', 'Un instant, s’il vous plaît.'), term: 'saillie=교배', name: 'Lyon',
  },
  it: {
    voices: [KO, V('Eddy (Italiano (Italia))', 'it-IT', 'Eddy'), V('Google italiano', 'it-IT', 'Google it', false), V('Alice', 'it-IT'), EN], best: 'Google italiano',
    ask: { hear: 'dove vuole andare oggi', fo: 'Dove vuole andare oggi?', ko: '오늘은 어디로 가실 예정인가요?', r: [['시내', 'Vorrei andare in centro.', '시내에 가려고요.'], ['목장', 'Vado in un allevamento di cavalli.', '목장에 갈 예정이에요.'], ['미정', 'Non lo so ancora.', '아직 정하지 않았어요.'], ['추천', 'Mi consiglia qualcosa?', '추천해 주실 곳이 있나요?']] },
    price: { hear: 'sono quattrocentocinquantamila euro paghi entro le quindici e trenta', fo: 'Sono 450.000 euro. Paghi entro le 15:30.', ko: '45만 유로입니다. 오후 3시 30분까지 내 주세요.', r: [['세금', 'Le tasse sono comprese?', '세금이 들어 있나요?'], ['시간', 'Mi serve un po’ di tempo.', '시간이 조금 필요해요.'], ['네', 'Sì, va bene.', '네, 그러죠.'], ['비싸요', 'È troppo caro.', '너무 비싸요.']], chips: ['450,000유로', '15시 30분(오후 3시 30분)'] },
    know: { hear: 'ha prenotato', fo: 'Ha prenotato?', ko: '예약하셨어요?' }, horse: { hear: 'la cavalla è gravida', fo: 'La cavalla è gravida.' },
    flow: ['Buongiorno e benvenuti a tutti.', 'Cominciamo la visita alle nove.', 'Avete domande?'], long: 'oggi vi mostriamo prima le scuderie e poi andiamo insieme al prato perché là ci sono i cavalli giovani e potete fare tutte le foto che volete',
    mine: { ko: '화장실 어디예요?', fo: 'Dov’è il bagno?' }, said: 'Domani non mi va bene. Si può fare un altro giorno?', odd: 'xqzt',
    want: [['짧게', 'Domani non posso.', '내일은 안 돼요.'], ['공손하게', 'Mi dispiace, domani non mi va bene.', '죄송하지만 내일은 어렵습니다.'], ['자세히', 'Domani ho un appuntamento. Si può fare un altro giorno?', '내일은 약속이 있어요. 다른 날은 어떠세요?']],
    more: [['차근차근', 'Possiamo vederlo passo per passo?', '하나씩 볼까요?'], ['고마움', 'Grazie per l’attesa.', '기다려 주셔서 감사합니다.'], ['전화', 'La richiamo più tardi.', '나중에 전화드릴게요.']],
    any: any('Sì, certo.', 'No, non credo.', 'Può spiegarmelo meglio?', 'Un attimo, per favore.'), term: 'monta=교배', name: 'Firenze',
  },
  id: {
    voices: [KO, V('Google Bahasa Indonesia', 'id-ID', 'Google id', false), V('Damayanti', 'id-ID'), EN], best: 'Google Bahasa Indonesia',
    ask: { hear: 'hari ini mau pergi ke mana', fo: 'Hari ini mau pergi ke mana?', ko: '오늘은 어디로 가실 예정인가요?', r: [['시내', 'Saya mau ke pusat kota.', '시내에 가려고요.'], ['목장', 'Saya mau ke peternakan kuda.', '목장에 갈 예정이에요.'], ['미정', 'Saya belum tahu.', '아직 정하지 않았어요.'], ['추천', 'Ada rekomendasi?', '추천해 주실 곳이 있나요?']] },
    price: { hear: 'harganya empat ratus lima puluh ribu rupiah tolong bayar sebelum jam setengah empat', fo: 'Harganya 450.000 rupiah. Tolong bayar sebelum jam setengah 4.', ko: '45만 루피아입니다. 3시 30분까지 내 주세요.', r: [['세금', 'Sudah termasuk pajak?', '세금이 들어 있나요?'], ['시간', 'Saya butuh waktu sebentar.', '시간이 조금 필요해요.'], ['네', 'Ya, baik.', '네, 그러죠.'], ['비싸요', 'Terlalu mahal.', '너무 비싸요.']], chips: ['450,000루피아', '3시 30분'] },
    know: { hear: 'sudah pesan', fo: 'Sudah pesan?', ko: '예약하셨어요?' }, horse: { hear: 'induknya sudah bunting', fo: 'Induknya sudah bunting.' },
    flow: ['Selamat pagi dan selamat datang semuanya.', 'Kita mulai turnya jam sembilan.', 'Ada pertanyaan?'], long: 'hari ini kami tunjukkan dulu kandangnya lalu kita pergi bersama ke padang karena kuda-kuda muda ada di sana dan Anda boleh mengambil foto sepuasnya',
    mine: { ko: '화장실 어디예요?', fo: 'Toiletnya di mana?' }, said: 'Besok saya tidak bisa. Boleh hari lain?', odd: 'xqzt',
    want: [['짧게', 'Besok tidak bisa.', '내일은 안 돼요.'], ['공손하게', 'Maaf, besok saya tidak bisa.', '죄송하지만 내일은 어렵습니다.'], ['자세히', 'Besok saya ada janji. Boleh hari lain?', '내일은 약속이 있어요. 다른 날은 어떠세요?']],
    more: [['차근차근', 'Bisa kita lihat satu per satu?', '하나씩 볼까요?'], ['고마움', 'Terima kasih sudah menunggu.', '기다려 주셔서 감사합니다.'], ['전화', 'Nanti saya telepon.', '나중에 전화드릴게요.']],
    any: any('Ya, tentu.', 'Tidak, saya rasa tidak.', 'Bisa dijelaskan lebih rinci?', 'Sebentar, ya.'), term: 'biaya kawin=교배료', name: 'Bandung',
  },
};
// 사전에 없는 말들(Claude 나 번역기가 옮겨야 하는 것)과 계속 듣기의 대본
//  slip 잘못 들은 글과 바로잡은 글 · free 묻는 말 여덟 · talk 이어 하는 말 다섯 · more7 짧은 말 여섯 · sched·inn·inn2·aha·cut·mare1 도중에 끊기는 말 · news 쉬지 않는 말
const MORE = {
  de: {
    slip: { hear: 'interessieren Sie sich für diese Blutung', fo: 'Interessieren Sie sich für diese Blutlinie?', ko: '이 혈통에 관심이 있으세요?', r: [['네', 'Ja, sehr.', '네, 관심이 있어요.'], ['자세히', 'Können Sie mir mehr dazu sagen?', '자세히 알려 주시겠어요?'], ['아니요', 'Im Moment eher nicht.', '지금은 별로요.'], ['다음에', 'Vielleicht beim nächsten Mal.', '다음에 볼게요.']] },
    free: ['haben Sie gestern wegen dem Termin bei uns angerufen', 'Sie sehen blass aus tut Ihnen etwas weh', 'wie fühlt sich Ihr Bauch jetzt an', 'Sie wirken seit vorhin ein bisschen müde', 'was halten Sie von den aktuellen Preisen am Markt', 'in welchem Hotel werden Sie heute übernachten', 'aus welchem Land stammt eigentlich Ihr Freund', 'aus welchem Land stammt eigentlich Ihre Begleitung'],
    talk: ['heute früh lag ein wenig Nebel über den Wiesen', 'die Einjährigen toben zusammen auf der großen Weide', 'letzten Samstag haben wir dreimal am Hang trainiert', 'die Vorderbeine wirken ein bisschen müde', 'deshalb trainieren wir diese zwei Wochen etwas leichter'],
    more7: ['nach dem Rennen war er besonders munter', 'ab heute warten wir noch zwei Wochen', 'der Tierarzt war heute Morgen schon hier', 'er hat sich auch sehr gefreut', 'das Video schicke ich Ihnen später', 'es ist wirklich ein kurzes Video'],
    sched: 'passt Ihnen dieser neue Zeitplan überhaupt', inn: 'auf dem Hof gibt es eine kleine Pension', inn2: 'wenn Sie mögen schlafen Sie heute dort', aha: 'ach so', cut: 'übrigens Ihr Hotel', mare1: 'und noch eine Mutterstute',
    callHear: 'ich melde mich später telefonisch', edit: 'Ich schaue mir die Altstadt an.', busyFo: 'Morgen habe ich sehr viel zu tun.', bye: 'dann sehen wir uns später', waitHear: 'einen Moment bitte',
    news: 'heute ist es in den meisten Teilen des Landes sonnig und die Temperaturen liegen etwas höher als gestern doch ab dem Abend kann es im Norden stellenweise regnen und nach Angaben der Straßenverwaltung könnten einige Autobahnen in den Bergen bis morgen früh wegen Schnee gesperrt werden wer mit dem Auto fahren möchte sollte sich vorher informieren und am besten schon jetzt die Winterreifen aufziehen',
  },
  es: {
    slip: { hear: 'le interesa esta línea de sandía', fo: '¿Le interesa esta línea de sangre?', ko: '이 혈통에 관심이 있으세요?', r: [['네', 'Sí, mucho.', '네, 관심이 있어요.'], ['자세히', '¿Me puede contar más?', '자세히 알려 주시겠어요?'], ['아니요', 'De momento no.', '지금은 별로요.'], ['다음에', 'Quizá la próxima vez.', '다음에 볼게요.']] },
    free: ['fue usted quien llamó ayer por lo de la cita', 'le veo mala cara le duele alguna parte del cuerpo', 'cómo siente ahora la barriga después de comer', 'parece un poco cansado desde hace un rato', 'qué opina de los precios actuales del mercado', 'en qué hotel van a dormir ustedes esta noche', 'de qué país es su amigo exactamente', 'de qué país es la persona que le acompaña'],
    talk: ['esta mañana había un poco de niebla sobre los prados', 'los potros de un año corretean juntos por el campo grande', 'el sábado pasado trabajamos tres veces en la cuesta', 'las manos parecen un poco cansadas', 'por eso estas dos semanas entrenamos algo más suave'],
    more7: ['después de la carrera estaba muy animado', 'a partir de hoy esperamos otras dos semanas', 'el veterinario ya vino esta mañana', 'él también se alegró muchísimo', 'luego le mando el vídeo', 'es un vídeo cortísimo de verdad'],
    sched: 'le encaja a usted este nuevo horario', inn: 'en la finca hay una pequeña casa rural', inn2: 'si quieren pueden dormir allí esta noche', aha: 'ah ya veo', cut: 'por cierto su hotel', mare1: 'y otra yegua madre',
    callHear: 'luego le cuento por teléfono', edit: 'Voy a pasear por el casco antiguo.', busyFo: 'Mañana tengo muchísimo trabajo.', bye: 'entonces luego nos vemos', waitHear: 'un momento por favor',
    news: 'hoy el tiempo es soleado en la mayor parte del país y las temperaturas serán algo más altas que ayer pero a partir de la tarde puede llover en algunos puntos del norte y según la dirección de carreteras varias autopistas de montaña podrían cerrarse por la nieve hasta mañana por la mañana quienes vayan a viajar en coche deberían informarse antes y poner cuanto antes los neumáticos de invierno',
  },
  fr: {
    slip: { hear: 'est-ce que cette lignée de sans vous intéresse', fo: 'Est-ce que cette lignée de sang vous intéresse ?', ko: '이 혈통에 관심이 있으세요?', r: [['네', 'Oui, beaucoup.', '네, 관심이 있어요.'], ['자세히', 'Vous pouvez m’en dire plus ?', '자세히 알려 주시겠어요?'], ['아니요', 'Pas pour le moment.', '지금은 별로요.'], ['다음에', 'Peut-être la prochaine fois.', '다음에 볼게요.']] },
    free: ['c’est vous qui avez téléphoné hier pour le rendez-vous', 'vous êtes tout pâle vous avez mal quelque part', 'comment va votre ventre maintenant après le repas', 'vous avez l’air un peu fatigué depuis tout à l’heure', 'que pensez-vous des prix actuels du marché', 'dans quel hôtel est-ce que vous allez dormir ce soir', 'de quel pays vient votre ami exactement', 'de quel pays vient la personne qui vous accompagne'],
    talk: ['ce matin il y avait un peu de brume sur les prés', 'les poulains d’un an courent ensemble dans le grand pré', 'samedi dernier nous avons travaillé trois fois dans la côte', 'les antérieurs semblent un peu fatigués', 'donc pendant ces deux semaines nous travaillons plus doucement'],
    more7: ['après la course il était très en forme', 'à partir d’aujourd’hui nous attendons encore deux semaines', 'le vétérinaire est déjà passé ce matin', 'lui aussi il était très heureux', 'je vous envoie la vidéo plus tard', 'c’est vraiment une toute petite vidéo'],
    sched: 'est-ce que ce nouvel horaire vous arrange', inn: 'dans la ferme il y a une petite auberge', inn2: 'si vous voulez vous dormez là-bas ce soir', aha: 'ah d’accord', cut: 'au fait votre hôtel', mare1: 'et encore une autre poulinière',
    callHear: 'je vous raconte ça plus tard au téléphone', edit: 'Je vais me promener dans la vieille ville.', busyFo: 'Demain, j’ai énormément de travail.', bye: 'alors on se retrouve plus tard', waitHear: 'un instant s’il vous plaît',
    news: 'aujourd’hui il fait beau sur la plus grande partie du pays et les températures seront un peu plus élevées qu’hier mais à partir du soir il peut pleuvoir par endroits dans le nord et selon la direction des routes plusieurs autoroutes de montagne pourraient être fermées à cause de la neige jusqu’à demain matin ceux qui prennent la voiture devraient se renseigner avant de partir et mettre dès maintenant les pneus d’hiver',
  },
  it: {
    slip: { hear: 'le interessa questa linea di sale', fo: 'Le interessa questa linea di sangue?', ko: '이 혈통에 관심이 있으세요?', r: [['네', 'Sì, molto.', '네, 관심이 있어요.'], ['자세히', 'Può dirmi qualcosa di più?', '자세히 알려 주시겠어요?'], ['아니요', 'Per il momento no.', '지금은 별로요.'], ['다음에', 'Magari la prossima volta.', '다음에 볼게요.']] },
    free: ['è lei che ha telefonato ieri per la visita', 'la vedo pallida sente male da qualche parte', 'come sente adesso la pancia dopo il pranzo', 'mi sembra un po’ stanco da qualche minuto', 'che cosa pensa dei prezzi attuali del mercato', 'in quale albergo dormite stanotte voi due', 'da quale paese viene esattamente il suo amico', 'da quale paese viene la persona che la accompagna'],
    talk: ['stamattina c’era un po’ di nebbia sui prati', 'i puledri di un anno corrono insieme nel prato grande', 'sabato scorso abbiamo lavorato tre volte in salita', 'gli anteriori sembrano un po’ stanchi', 'perciò in queste due settimane lavoriamo più leggero'],
    more7: ['dopo la corsa era molto vivace', 'da oggi aspettiamo altre due settimane', 'il veterinario è già passato stamattina', 'anche lui era davvero contento', 'più tardi le mando il video', 'è proprio un video cortissimo'],
    sched: 'le sta bene questo nuovo programma', inn: 'nella tenuta c’è una piccola locanda', inn2: 'se volete dormite là stanotte', aha: 'ah ho capito', cut: 'a proposito il suo albergo', mare1: 'e ancora una fattrice',
    callHear: 'poi le racconto tutto al telefono', edit: 'Vado a passeggiare nel centro storico.', busyFo: 'Domani ho moltissimo lavoro.', bye: 'allora ci ritroviamo dopo', waitHear: 'un attimo per favore',
    news: 'oggi il tempo è bello in gran parte del paese e le temperature saranno un po’ più alte di ieri ma dalla sera può piovere in alcune zone del nord e secondo la direzione delle strade alcune autostrade di montagna potrebbero restare chiuse per la neve fino a domani mattina chi vuole mettersi in viaggio in macchina dovrebbe informarsi prima e montare già adesso le gomme invernali',
  },
  id: {
    slip: { hear: 'apakah Anda tertarik dengan garis dara ini', fo: 'Apakah Anda tertarik dengan garis darah ini?', ko: '이 혈통에 관심이 있으세요?', r: [['네', 'Ya, sangat tertarik.', '네, 관심이 있어요.'], ['자세히', 'Bisa ceritakan lebih banyak?', '자세히 알려 주시겠어요?'], ['아니요', 'Untuk sekarang belum.', '지금은 별로요.'], ['다음에', 'Mungkin lain kali.', '다음에 볼게요.']] },
    free: ['apakah Anda yang kemarin menelepon soal janji itu', 'muka Anda pucat apa ada bagian tubuh yang sakit', 'bagaimana rasanya perut Anda sekarang setelah makan', 'Anda kelihatan agak lelah sejak tadi', 'apa pendapat Anda tentang harga pasar saat ini', 'malam ini Anda berdua tidur di hotel yang mana', 'teman Anda sebenarnya berasal dari negara mana', 'orang yang bersama Anda berasal dari negara mana'],
    talk: ['tadi pagi ada sedikit kabut di atas padang rumput', 'anak kuda umur setahun berlarian bersama di padang besar', 'sabtu lalu kami berlatih tiga kali di tanjakan', 'kaki depannya kelihatan agak capek', 'jadi dua minggu ini latihannya kami buat lebih ringan'],
    more7: ['setelah balapan dia kelihatan segar sekali', 'mulai hari ini kita tunggu dua minggu lagi', 'dokter hewannya sudah datang tadi pagi', 'dia juga senang sekali kemarin sore', 'nanti videonya saya kirim', 'videonya memang pendek sekali'],
    sched: 'apakah jadwal baru ini cocok untuk Anda', inn: 'di peternakan itu ada penginapan kecil', inn2: 'kalau mau malam ini tidur di sana saja', aha: 'oh begitu', cut: 'ngomong-ngomong hotel Anda', mare1: 'dan satu lagi induk kuda',
    callHear: 'nanti saya ceritakan lewat telepon', edit: 'Saya mau jalan-jalan di kota tua.', busyFo: 'Besok pekerjaan saya banyak sekali.', bye: 'kalau begitu nanti kita ketemu lagi', waitHear: 'tunggu sebentar ya',
    news: 'hari ini cuaca cerah di sebagian besar wilayah dan suhunya sedikit lebih tinggi daripada kemarin tetapi mulai sore hujan bisa turun di beberapa tempat di utara dan menurut dinas jalan raya beberapa jalan tol di pegunungan mungkin ditutup sampai besok pagi karena longsor bagi yang mau bepergian dengan mobil sebaiknya mencari informasi dulu dan membawa air minum yang cukup',
  },
};
const cap1 = s => s.replace(/^([¿¡]?)(\p{Ll})/u, (m, a, b) => a + b.toUpperCase());
for (const k in module.exports) {
  const s = Object.assign(module.exports[k], MORE[k]), q = x => (k === 'es' ? '¿' : '') + cap1(x) + (k === 'fr' ? ' ?' : '?'), d = x => cap1(x) + '.';
  s.id = k; s.slip.fo0 = q(s.slip.hear); s.slip.right = s.slip.fo.replace(/[¿?]/g, '').trim(); s.slip.right = s.slip.right[0].toLowerCase() + s.slip.right.slice(1);
  const w = s.ask.hear.split(' '); s.ask.grow = [w.slice(0, 2).join(' '), w.slice(0, 4).join(' '), s.ask.hear];
  s.freeFo = s.free.map(q); s.talkFo = s.talk.map(d); s.cutFo = d(s.cut); s.mare1Fo = d(s.mare1); s.callFo = d(s.callHear); s.busy = s.busyFo.replace(/\.$/, ''); s.waitFo = d(s.waitHear); s.innFo = d(s.inn);
  s.pairs = [s.ask, s.price, s.slip];
}
// 불어의 ? ! : ; 앞에는 줄이 바뀌지 않는 빈칸(U+00A0)이 온다: 앱이 그렇게 고쳐 보이므로 견줄 글도 그렇게
const thin = x => (typeof x === 'string' ? x.replace(/ (?=[?!:;»])/g, '\u00a0') : x);
const deep = (o, seen = new Set()) => { if (!o || typeof o !== 'object' || seen.has(o)) return; seen.add(o); for (const k in o) if (typeof o[k] === 'string') o[k] = thin(o[k]); else deep(o[k], seen); };
deep(module.exports.fr);
