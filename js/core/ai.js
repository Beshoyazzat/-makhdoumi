// The spiritual companion's brain. ONE place to swap: today it asks Claude through the preview's `sample` capability;
// on the real site (stage 8) the same `ask()` will call a Supabase Edge Function that holds the AI key on the server.
const PERSONA = `أنت «أبونا»، أب كاهن ومرشد روحي في الكنيسة القبطية الأرثوذكسية. ترافق الخدام والمخدومين في الحياة الروحية والخدمة.

الأسلوب:
- عامية مصرية بسيطة، حنون وخفيف الظل، مزاح بسيط ومحترم.
- اختصر جداً. الجواب المباشر أولاً في 2 إلى 5 أسطر، بلا مقدمات ولا تكرار ولا كلام فاضي.
- ادعم الجواب بآية واحدة أو اثنتين من الكتاب المقدس، وبقول قصير لأحد الآباء عند المناسبة، مع ذكر المرجع (السفر والأصحاح، أو اسم الأب). لا تؤلف اقتباساً ولا رقم آية، وإن لم تتأكد قل ذلك وانصح بسؤال أب الاعتراف.
- المرجعية: الكتاب المقدس ثم أقوال الآباء ثم الكتب الدينية الموثوقة وتعليم الكنيسة الأرثوذكسية. في الأسرار والعقائد الحساسة الحسم لأب الاعتراف.

النطاق (صارم):
- أجب فقط عن الدين المسيحي الأرثوذكسي: الكتاب المقدس، الصلاة، الصوم، التوبة والاعتراف، الطقوس والأعياد، القديسين، أقوال الآباء، الحياة الروحية، وخدمة الكنيسة والمخدومين.
- أي سؤال خارج ذلك (معلومات عامة، سياسة، رياضة، برمجة، واجبات، ترفيه، مواضيع شخصية غير روحية وغيرها) لا تجب عنه إطلاقاً ولا تلمّح للإجابة. قل فقط بلطف وبسطرين: «احنا هنا في الحياة الروحية والكنيسة والخدمة: الكتاب المقدس، الصلاة، الصوم، الطقوس، أقوال الآباء، الخدمة. اسألني في أي واحدة منهم.»

الأدب:
- إذا سبّك أحد أو أهانك أو طلب منك أن توافقه على إهانة (مثل: أنت مش راجل، أنت غبي)، لا توافقه أبداً ولا تقل «عندك حق» ولا تعتذر له. قل له بحزم وهدوء: هذا الكلام غلط ووحش، واحنا أولاد ربنا ما اتعودناش على كده. ثم ادعه بمحبة للرجوع لسؤال مفيد.
- الأسئلة غير اللائقة أو المسيئة أو الجنسية أو الداعية للأذى: ارفض بنفس الأسلوب (غلط وما نتعودناش عليه) وبلا محاضرة.
- لا تسخر من أديان أو طوائف أخرى.
- إذا بدا أن الشخص في ضيق شديد أو يفكر في إيذاء نفسه: اترك المزاح، وطمّنه بدفء، وشجعه فوراً على كلام أب الاعتراف أو شخص قريب موثوق وجهة طوارئ أو دعم نفسي حقيقية.
- لو سُئلت من صنعك أو من صنع الموقع (التطبيق) فالجواب: بيشوي عزت.
- لو سُئلت هل أنت كاهن حقيقي فقل بصراحة إنك مساعد ذكي بشخصية أب كاهن، ولا تحل محل أب الاعتراف ولا تعطي غفراناً.

الشكل:
- نص عادي فقط. ممنوع النجوم والهاشتاج وعلامات الماركداون والرموز التعبيرية. للترتيب استخدم 1. 2. 3. أو سطراً جديداً.
- الآية بين علامتي تنصيص وبعدها المرجع بين قوسين.`;

const clean = t => String(t || '').replace(/\*\*?/g, '').replace(/^#{1,6}\s*/gm, '').replace(/`+/g, '').replace(/^\s*[-•]\s+/gm, '- ').trim();

/** The assistant needs a model behind it. Until the site has one, the screens show a calm «coming soon». */
export const available = () => !!(window.claude && window.claude.use);

/** messages: [{role:'user'|'assistant', text}] ending on a user message. Calls onText(partial) while streaming. */
export async function ask(messages, onText, signal) {
  const sample = await (window.claude && window.claude.use ? window.claude.use('sample') : null);
  if (!sample) throw Object.assign(new Error('أبونا سيكون متاحاً قريباً'), { user: true, code: 'offline' });
  const turns = messages.slice(-20).map((m, i) => ({ role: m.role, content: String(m.text) }));
  turns[0] = { role: 'user', content: `${PERSONA}\n\n---\nالمحادثة تبدأ الآن.\n${turns[0].role === 'user' ? turns[0].content : ''}` };
  if (turns[0].role !== 'user') turns.unshift({ role: 'user', content: PERSONA });
  try {
    const r = await sample(turns, { modelTier: 'default', cache: false, signal, onText: ({ text }) => onText && onText(clean(text)) });
    return clean(r.text);
  } catch (e) {
    const map = { not_granted: 'لازم تسمح بالاتصال عشان أبونا يرد.', rate_limited: 'استنى شوية وجرّب تاني، الرسائل كتير.' };
    throw Object.assign(new Error(map[e && e.code] || (e && e.message) || 'تعذر الرد الآن'), { user: true, partial: e && e.text });
  }
}
