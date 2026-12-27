// Gender is guessed from the first name (only to keep girls out of the altar/readings draws). It is shown on the profile and can be corrected by hand.
import { normAr } from './util.js';
const FEMALE = `مريم ماريا ماري مارينا مارتينا مارتا مرثا مونيكا مايا ميرنا ميرا ميرفت ميرال ميار مروه مي منى مها منال منار مرفت ماجده مادونا مريانا فيرونيا فيكتوريا فيفي فيروز فرح فريال فاطمه كاترين كريستينا كرستينا كارول كارمن كلوديا كوثر دعاء دينا دانيا ديانا دميانه دوريس رنا ريم ريماس رحمه رضوى روان ريهام ريتا رانيا رشا زينب زينه سارة ساره سالي سلمى سماح سمر سهر سوزان سيلفيا سيسيل صوفيا صوفي شيماء شهد شروق شيرين صفاء ضحى عايده عبير علا عليه فاتن نانسي نادين نورهان نور نهى نهي نهال نوال نجلاء نسمه نعمه نيرمين نيفين ناردين هدى هدي هاله هبه هند هانيا هيام هايدي هاجر هنا وفاء ورد ولاء ياسمين ياسمينا يارا يمنى لارا ليديا لينا ليلى لمياء لبنى لجين لؤلؤ جوليا جاكلين جيهان جميله جورجيت جنى جودي حنان حنين خلود تريزا تيريزا تريز تاسوني تماف ثيودورا ثيوتوكيا اليزابيث ايمان امل اسراء ايه اسماء اميره اروى بسمه بسنت بتول بيسان بوسي تقى انجي ايرين ايريني ايفون ايفا ايمي لولا`.split(/\s+/).map(normAr);
const MALE_TA = ['حمزه', 'اسامه', 'معاويه', 'طلحه', 'بشاره', 'سلامه', 'عكاشه', 'قتاده', 'عباده', 'ربيعه', 'زكريا', 'نعمه الله'].map(normAr);
export function guessGender(name) {
  const parts = normAr(name).split(' ').filter(Boolean); const first = parts[0] || ''; if (!first) return '';
  if (FEMALE.includes(first)) return 'f';
  if (first === 'عبد' || first === 'ابو' || first === 'ابانوب') return 'm';
  if (first.endsWith('ه') && first.length > 3 && !MALE_TA.includes(first)) return 'f';
  return 'm';
}
export const genderOf = m => m.gender || guessGender(m.name);
export const GENDER = { m: 'ذكر', f: 'أنثى' };
