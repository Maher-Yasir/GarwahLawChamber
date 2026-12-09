'use client';

import Image from 'next/image';
import Link from 'next/link';
import Script from 'next/script';
import { useEffect, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { usePortfolioLocale } from '@/components/PortfolioLayout';
import { WhatsAppIcon } from '@/components/WhatsAppLink';

const FACEBOOK_URL = 'https://www.facebook.com/yasir.habib.98';
const CONTACT_NUMBER = '+923012940749';
const CONTACT_DISPLAY = '+92 301 2940749';
const CONTACT_EMAIL = 'maheryasirhabib54@gmail.com';
const WHATSAPP_URL = 'https://wa.me/923012940749?text=Hello%2C%20I%20would%20like%20to%20contact%20Garwah%20Law%20Chambers.';
const CHAMBERS = [
  {
    en: 'Garwah Law Chambers, District & Session Courts, Layyah, Punjab, Pakistan.',
    ur: 'گڑواہ لا چیمبرز، ڈسٹرکٹ اینڈ سیشن کورٹس، لیہ، پنجاب، پاکستان۔',
  },
  {
    en: 'Chamber No. 20, Zakariya Block, District Courts, Multan.',
    ur: 'چیمبر نمبر 20، زکریا بلاک، ڈسٹرکٹ کورٹس، ملتان۔',
  },
  {
    en: 'Suit No. 126, Metro Plaza, CMH Chowk, opposite Shell Petrol Pump, Multan Cantt.',
    ur: 'سوٹ نمبر 126، میٹرو پلازہ، سی ایم ایچ چوک، شیل پیٹرول پمپ کے سامنے، ملتان کینٹ۔',
  },
];

const PRACTICE_AREAS = [
  {
    title: { en: 'Civil & land revenue', ur: 'دیوانی و مال گزاری' },
    description: {
      en: 'Declaration, possession, partition and specific relief; mutation matters and appeals before the Board of Revenue, Punjab.',
      ur: 'اعلانیہ دعوے، قبضہ، تقسیم اور مخصوص داد رسی؛ انتقال کے معاملات اور بورڈ آف ریونیو پنجاب میں اپیلیں۔',
    },
  },
  {
    title: { en: 'Constitutional & service', ur: 'آئینی و سروس معاملات' },
    description: {
      en: 'Constitutional petitions under Article 199 and service, pension and employment matters before the Lahore High Court.',
      ur: 'آئین کے آرٹیکل 199 کے تحت آئینی درخواستیں، اور لاہور ہائی کورٹ میں سروس، پنشن اور ملازمت کے معاملات۔',
    },
  },
  {
    title: { en: 'Commercial & banking', ur: 'تجارتی و بینکاری معاملات' },
    description: {
      en: 'Recovery and contractual disputes before the Banking Courts, with advisory work informed by commercial-law study.',
      ur: 'بینکاری عدالتوں میں ریکوری اور معاہداتی تنازعات، نیز تجارتی قانون کے مطالعے پر مبنی قانونی مشاورت۔',
    },
  },
  {
    title: { en: 'Employment & labour', ur: 'ملازمت و محنت کے معاملات' },
    description: {
      en: 'Employment-contract and whistle-blower claims before the Labour Courts, an area also examined in counsel’s LL.M. thesis.',
      ur: 'لیبر کورٹس میں ملازمت کے معاہدوں اور مفادِ عامہ میں انکشاف کرنے والوں کے دعوے؛ یہ موضوع وکیل کے ایل ایل ایم مقالے میں بھی زیرِ مطالعہ رہا۔',
    },
  },
  {
    title: { en: 'Succession & inheritance', ur: 'جانشینی و وراثت' },
    description: {
      en: 'Succession certificates, letters of administration and inheritance partition under the Succession Act, 1925.',
      ur: 'Succession Act, 1925 کے تحت جانشینی سرٹیفکیٹ، خطوطِ انتظام اور وراثتی تقسیم کے معاملات۔',
    },
  },
];

const FATHER_EXPERIENCE = [
  {
    en: 'Founded Garwah Law Chambers in 1977.',
    ur: '1977 میں گڑواہ لا چیمبرز کی بنیاد رکھی۔',
  },
  {
    en: 'Founder and Senior Advocate.',
    ur: 'بانی اور سینئر ایڈووکیٹ۔',
  },
  {
    en: 'Recognized for criminal-trial advocacy.',
    ur: 'فوجداری مقدمات میں نمایاں وکالت کے لیے معروف۔',
  },
  {
    en: 'His son, Advocate High Court Maher Yasir Habib Garwah, carries the family into its second generation in court.',
    ur: 'ان کے صاحبزادے، ایڈووکیٹ ہائی کورٹ ماہر یاسر حبیب گڑواہ، عدالت میں خاندان کی دوسری نسل کی نمائندگی کرتے ہیں۔',
  },
];

const FATHER_AWARDS = [
  {
    en: 'Best Lawyer Award — Supreme Court.',
    ur: 'سپریم کورٹ کی جانب سے بہترین وکیل کا ایوارڈ۔',
  },
  {
    en: 'Layyah E-Media Association (LEMA) Award.',
    ur: 'لیہ ای میڈیا ایسوسی ایشن (LEMA) کا ایوارڈ۔',
  },
];

const YASIR_EXPERIENCE = [
  {
    en: 'Punjab Bar Council — enrolled as an Advocate in 2015.',
    ur: 'پنجاب بار کونسل — 2015 میں ایڈووکیٹ کے طور پر اندراج۔',
  },
  {
    en: 'Lahore High Court, Multan Bench — enrolled as an Advocate High Court in 2017.',
    ur: 'لاہور ہائی کورٹ، ملتان بینچ — 2017 میں ایڈووکیٹ ہائی کورٹ کے طور پر اندراج۔',
  },
  {
    en: 'High Court Bar Association, Multan — Executive Member in 2018.',
    ur: 'ہائی کورٹ بار ایسوسی ایشن، ملتان — 2018 میں ایگزیکٹو ممبر۔',
  },
  {
    en: 'District Bar Association, Layyah — Member since 2015.',
    ur: 'ڈسٹرکٹ بار ایسوسی ایشن، لیہ — 2015 سے ممبر۔',
  },
  {
    en: 'Lecturer in Law at Gillani Law College (2018; 2025–26), School of Law & Management (2018), and Times University (2025).',
    ur: 'گِلانی لا کالج (2018؛ 2025–26)، اسکول آف لا اینڈ مینجمنٹ (2018)، اور ٹائمز یونیورسٹی (2025) میں قانون کے لیکچرار۔',
  },
];

type PortfolioIconName = 'conversation' | 'courthouse' | 'education' | 'work' | 'mail' | 'phone';

function PortfolioIcon({ name }: { name: PortfolioIconName }) {
  return (
    <svg className="portfolio-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {name === 'conversation' && <>
        <path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H6l-3 2v-5.5A7.5 7.5 0 1 1 20 11.5Z" />
        <path d="M8 10h8M8 13h5" />
      </>}
      {name === 'courthouse' && <>
        <path d="m3 9 9-6 9 6H3Z" />
        <path d="M5 10v8M9 10v8M15 10v8M19 10v8M3 21h18M4 18h16" />
      </>}
      {name === 'education' && <>
        <path d="m2 9 10-5 10 5-10 5L2 9Z" />
        <path d="M6 11v5c3.5 2.5 8.5 2.5 12 0v-5M22 9v6" />
      </>}
      {name === 'work' && <>
        <rect x="3" y="7" width="18" height="13" rx="2" />
        <path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12h18M10 12v2h4v-2" />
      </>}
      {name === 'mail' && <>
        <rect x="3" y="5" width="18" height="14" rx="2" />
        <path d="m4 7 8 6 8-6" />
      </>}
      {name === 'phone' && <path d="M8 3H5a2 2 0 0 0-2 2c0 8.8 7.2 16 16 16a2 2 0 0 0 2-2v-3l-5-2-2 3a14 14 0 0 1-7-7l3-2-2-5Z" />}
    </svg>
  );
}

type BlogPost = {
  slug: string;
  image: string;
  imageAlt: { en: string; ur: string };
  category: { en: string; ur: string };
  title: { en: string; ur: string };
  excerpt: { en: string; ur: string };
  paragraphs: { en: string[]; ur: string[] };
};

const BLOG_POSTS: BlogPost[] = [
  {
    slug: 'prepare-for-a-legal-consultation',
    image: '/blog-consultation.jpg',
    imageAlt: {
      en: 'People discussing around a table in an office',
      ur: 'دفتر میں میز کے گرد گفتگو کرتے افراد',
    },
    category: { en: 'PRACTICAL GUIDANCE', ur: 'عملی رہنمائی' },
    title: { en: 'How to prepare for a legal consultation', ur: 'قانونی مشاورت کی تیاری کیسے کریں' },
    excerpt: {
      en: 'A few simple steps can help you explain your concerns clearly and make the most of your first conversation.',
      ur: 'چند سادہ اقدامات آپ کو اپنا مسئلہ واضح کرنے اور پہلی گفتگو سے بہتر فائدہ اٹھانے میں مدد دے سکتے ہیں۔',
    },
    paragraphs: {
      en: [
        'Write a short timeline of important events, including dates you remember and the people involved. A clear sequence can make a complicated story easier to discuss.',
        'Gather relevant letters, agreements, notices, and court papers. Keep originals safe and bring copies when possible. Do not send sensitive documents through a public channel.',
        'List the questions you want answered. This is general information, not legal advice; the right next steps depend on the facts and applicable law.',
      ],
      ur: [
        'اہم واقعات کی مختصر ترتیب لکھیں، ان تاریخوں سمیت جو آپ کو یاد ہوں اور متعلقہ افراد کے نام بھی۔ واضح ترتیب سے پیچیدہ معاملہ سمجھانا آسان ہو سکتا ہے۔',
        'متعلقہ خطوط، معاہدے، نوٹس اور عدالتی کاغذات جمع کریں۔ اصل دستاویزات محفوظ رکھیں اور ممکن ہو تو نقول ساتھ لائیں۔ حساس دستاویزات عوامی ذرائع سے نہ بھیجیں۔',
        'اپنے سوالات کی فہرست بنائیں۔ یہ عمومی معلومات ہیں، قانونی مشورہ نہیں؛ درست اگلے اقدامات حقائق اور قابلِ اطلاق قانون پر منحصر ہوتے ہیں۔',
      ],
    },
  },
  {
    slug: 'organize-your-case-documents',
    image: '/blog-documents.jpg',
    imageAlt: {
      en: 'A person writing on paperwork with a pen',
      ur: 'قلم سے کاغذات پر لکھتا ہوا شخص',
    },
    category: { en: 'DOCUMENTS & RECORDS', ur: 'دستاویزات اور ریکارڈ' },
    title: { en: 'Keeping your case documents organized', ur: 'اپنے مقدمے کی دستاویزات منظم رکھنا' },
    excerpt: {
      en: 'A consistent filing habit makes it easier to find important papers and track what has happened.',
      ur: 'دستاویزات کو باقاعدگی سے ترتیب دینے سے اہم کاغذات تلاش کرنا اور پیش رفت دیکھنا آسان ہوتا ہے۔',
    },
    paragraphs: {
      en: [
        'Keep documents together in date order and separate originals from working copies. A simple index or folder labels can save time later.',
        'Make a brief note when you receive or submit a document, including the date and how it was delivered. Store digital copies in a secure place.',
        'Confirm hearing dates and procedural steps with your lawyer or the relevant court source. This general guide does not replace advice about a particular matter.',
      ],
      ur: [
        'دستاویزات کو تاریخ کے مطابق ایک جگہ رکھیں اور اصل کاغذات کو کام کی نقول سے الگ رکھیں۔ سادہ فہرست یا فولڈر کے لیبل بعد میں وقت بچا سکتے ہیں۔',
        'کسی دستاویز کے موصول یا جمع ہونے پر تاریخ اور طریقۂ ترسیل سمیت مختصر نوٹ لکھیں۔ ڈیجیٹل نقول محفوظ جگہ پر رکھیں۔',
        'سماعت کی تاریخ اور طریقۂ کار کی تصدیق اپنے وکیل یا متعلقہ عدالتی ذریعے سے کریں۔ یہ عمومی رہنمائی کسی خاص معاملے کے مشورے کا متبادل نہیں۔',
      ],
    },
  },
  {
    slug: 'responding-to-a-legal-notice',
    image: '/lady-justice.jpg',
    imageAlt: {
      en: 'Photograph of a Lady Justice statue',
      ur: 'انصاف کی علامت لیڈی جسٹس کا مجسمہ',
    },
    category: { en: 'LEGAL AWARENESS', ur: 'قانونی آگاہی' },
    title: { en: 'What to do when you receive a legal notice', ur: 'قانونی نوٹس ملنے پر کیا کریں' },
    excerpt: {
      en: 'Read carefully, keep the full record, and get advice promptly rather than ignoring an important document.',
      ur: 'نوٹس غور سے پڑھیں، مکمل ریکارڈ محفوظ رکھیں اور اہم دستاویز کو نظر انداز کرنے کے بجائے بروقت مشورہ لیں۔',
    },
    paragraphs: {
      en: [
        'Keep the notice, envelope, attachments, and any delivery record together. Note when and how it reached you.',
        'Avoid replying in haste or making commitments before you understand the request. Deadlines and legal effects vary, so have the document reviewed promptly by a qualified lawyer.',
        'This article is a general starting point only. It is not a legal opinion and does not create a lawyer-client relationship.',
      ],
      ur: [
        'نوٹس، لفافہ، منسلک کاغذات اور ترسیل کا ریکارڈ ایک ساتھ محفوظ رکھیں۔ موصول ہونے کی تاریخ اور طریقہ نوٹ کریں۔',
        'درخواست سمجھے بغیر جلدی میں جواب دینے یا وعدہ کرنے سے گریز کریں۔ آخری تاریخیں اور قانونی اثرات مختلف ہو سکتے ہیں، اس لیے کسی مستند وکیل سے جلد دستاویز کا جائزہ لیں۔',
        'یہ مضمون صرف عمومی ابتدائی معلومات ہے۔ یہ قانونی رائے نہیں اور نہ ہی وکیل اور مؤکل کا تعلق قائم کرتا ہے۔',
      ],
    },
  },
  {
    slug: 'build-a-clear-document-timeline',
    image: '/blog-timeline.jpg',
    imageAlt: {
      en: 'A fountain pen writing notes on paper',
      ur: 'کاغذ پر نوٹس لکھتا ہوا فاؤنٹین پین',
    },
    category: { en: 'PRACTICAL GUIDANCE', ur: 'عملی رہنمائی' },
    title: { en: 'Building a clear timeline for your matter', ur: 'اپنے معاملے کی واضح ترتیب بنائیں' },
    excerpt: {
      en: 'A simple dated list can help you keep important events, correspondence, and records in order.',
      ur: 'تاریخ وار سادہ فہرست اہم واقعات، خط و کتابت اور ریکارڈ کو ترتیب میں رکھنے میں مدد دیتی ہے۔',
    },
    paragraphs: {
      en: [
        'Start with the earliest event you can confidently date, then add the key events that followed. Separate what you know firsthand from what you were told.',
        'For each entry, note any related letter, receipt, message, or other record. Keep the original file unchanged and make a separate working copy if you need to annotate it.',
        'A timeline can support a discussion with counsel, but it does not replace reviewing the original evidence or getting advice about your situation.',
      ],
      ur: [
        'اس پہلے واقعے سے آغاز کریں جس کی تاریخ آپ کو یقین سے معلوم ہو، پھر اس کے بعد کے اہم واقعات شامل کریں۔ اپنی دیکھی ہوئی بات اور سنی ہوئی بات الگ رکھیں۔',
        'ہر اندراج کے ساتھ متعلقہ خط، رسید، پیغام یا دوسرا ریکارڈ نوٹ کریں۔ اصل فائل محفوظ رکھیں اور وضاحت لکھنے کے لیے الگ نقل استعمال کریں۔',
        'واقعات کی ترتیب وکیل سے گفتگو میں مدد دے سکتی ہے، لیکن یہ اصل ثبوت کے جائزے یا آپ کے معاملے کے قانونی مشورے کا متبادل نہیں۔',
      ],
    },
  },
  {
    slug: 'prepare-for-a-court-appearance',
    image: '/blog-court.jpg',
    imageAlt: {
      en: 'Close-up photograph of a wooden judge’s gavel',
      ur: 'لکڑی کے عدالتی ہتھوڑے کی قریب سے لی گئی تصویر',
    },
    category: { en: 'PRACTICAL GUIDANCE', ur: 'عملی رہنمائی' },
    title: { en: 'Preparing for a court appearance', ur: 'عدالت میں پیشی کی تیاری' },
    excerpt: {
      en: 'Confirm the practical details, keep your papers organized, and follow the instructions given for your matter.',
      ur: 'عملی تفصیلات کی تصدیق کریں، کاغذات منظم رکھیں اور اپنے معاملے کے لیے دی گئی ہدایات پر عمل کریں۔',
    },
    paragraphs: {
      en: [
        'Confirm the date, time, location, and any instructions with your lawyer or the relevant court source. Do not rely on an old note if you have received an update.',
        'Keep the documents requested for the appearance together and bring identification if you have been instructed to do so. Allow time for travel and entry procedures.',
        'Court procedures differ by place and case. Follow the directions for your specific matter and ask your lawyer if anything is unclear.',
      ],
      ur: [
        'تاریخ، وقت، مقام اور ہدایات کی تصدیق اپنے وکیل یا متعلقہ عدالتی ذریعے سے کریں۔ نئی اطلاع ملنے کے بعد پرانے نوٹ پر انحصار نہ کریں۔',
        'پیشی کے لیے مطلوبہ دستاویزات ایک ساتھ رکھیں اور اگر ہدایت دی گئی ہو تو شناختی دستاویز ساتھ لائیں۔ سفر اور داخلے کے لیے مناسب وقت رکھیں۔',
        'عدالتی طریقۂ کار مقام اور مقدمے کے لحاظ سے مختلف ہوتا ہے۔ اپنے معاملے کی ہدایات پر عمل کریں اور کوئی بات واضح نہ ہو تو اپنے وکیل سے پوچھیں۔',
      ],
    },
  },
];

function PageIntro({ eyebrow, title, lead }: { eyebrow: string; title: ReactNode; lead: string }) {
  return (
    <section className="portfolio-page-intro">
      <p className="portfolio-eyebrow"><span /> {eyebrow}</p>
      <h1>{title}</h1>
      {lead && <p className="portfolio-page-lead">{lead}</p>}
    </section>
  );
}

function PortfolioContactActions({ ur }: { ur: boolean }) {
  return (
    <div className="portfolio-contact-actions">
      <a
        className="portfolio-contact-option"
        href={`tel:${CONTACT_NUMBER}`}
        aria-label={`${ur ? 'فون کریں' : 'Call'} ${CONTACT_DISPLAY}`}
      >
        <span className="portfolio-contact-option-icon"><PortfolioIcon name="phone" /></span>
        <span>
          <small>{ur ? 'فون کریں' : 'Call'}</small>
          <strong dir="ltr">{CONTACT_DISPLAY}</strong>
        </span>
      </a>
      <a
        className="portfolio-contact-option"
        href={WHATSAPP_URL}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={ur ? 'واٹس ایپ پر پیغام بھیجیں' : 'Message on WhatsApp'}
      >
        <span className="portfolio-contact-option-icon" aria-hidden="true"><WhatsAppIcon /></span>
        <span>
          <small>{ur ? 'واٹس ایپ' : 'WhatsApp'}</small>
          <strong dir="ltr">{CONTACT_DISPLAY}</strong>
        </span>
      </a>
    </div>
  );
}

export function PortfolioHome() {
  const locale = usePortfolioLocale();
  const ur = locale === 'ur';

  return (
    <>
      <section className="portfolio-hero">
        <div className="portfolio-hero-copy">
          <p className="portfolio-eyebrow"><span /> {ur ? 'ایڈووکیٹ ہائی کورٹ · گڑواہ لا چیمبرز' : 'ADVOCATE HIGH COURT · GARWAH LAW CHAMBERS'}</p>
          <h1>{ur ? <><em>ماہر یاسر حبیب</em><br />گڑواہ</> : <><em>Maher Yasir</em><br />Habib Garwah</>}</h1>
          <p className="portfolio-intro">
            {ur
              ? 'پنجاب بار کونسل میں 2015 اور لاہور ہائی کورٹ، ملتان بینچ میں 2017 سے اندراج۔ جنوبی پنجاب میں ٹرائل اور اپیلیٹ پریکٹس۔'
              : 'Enrolled with the Punjab Bar Council in 2015 and the Lahore High Court, Multan Bench, in 2017. Trial and appellate practice across South Punjab.'}
          </p>
          <div className="portfolio-actions">
            <a className="portfolio-primary" href={FACEBOOK_URL} target="_blank" rel="noopener noreferrer">
              {ur ? 'فیس بک پر رابطہ کریں' : 'Connect on Facebook'} <span aria-hidden="true">↗</span>
            </a>
            <Link className="portfolio-secondary" href="/about">
              {ur ? 'چیمبر کے بارے میں' : 'Discover the chamber'} <span aria-hidden="true">→</span>
            </Link>
          </div>
          <PortfolioContactActions ur={ur} />
        </div>
        <div className="portfolio-hero-image">
          <Image
            src="/advocate-portrait.png"
            alt={ur ? 'عدالتی لباس میں ایڈووکیٹ ہائی کورٹ ماہر یاسر حبیب گڑواہ' : 'Advocate High Court Maher Yasir Habib Garwah in court attire'}
            width={831}
            height={768}
            priority
          />
        </div>
        <a className="portfolio-scroll" href="#practice">{ur ? 'میدانِ عمل دیکھیں' : 'EXPLORE THE PRACTICE'} <span aria-hidden="true">↓</span></a>
      </section>

      <section className="portfolio-practice" id="practice">
        <div className="portfolio-section-heading">
          <p className="portfolio-eyebrow"><span /> {ur ? 'میدانِ عمل' : 'AREAS OF PRACTICE'}</p>
          <h2>{ur ? <>واضح مشاورت۔<br /><em>پُرعزم وکالت۔</em></> : <>Clear counsel.<br /><em>Committed advocacy.</em></>}</h2>
        </div>
        <div className="portfolio-practice-list">
          {PRACTICE_AREAS.map((area, index) => (
            <article key={area.title.en}>
              <span className="portfolio-number">{String(index + 1).padStart(2, '0')}</span>
              <div><h3>{ur ? area.title.ur : area.title.en}</h3><p>{ur ? area.description.ur : area.description.en}</p></div>
              <span className="portfolio-arrow" aria-hidden="true">↗</span>
            </article>
          ))}
        </div>
      </section>

      <section className="portfolio-home-about">
        <div>
          <p className="portfolio-eyebrow"><span /> {ur ? 'چیمبر کا تعارف' : 'ABOUT THE CHAMBER'}</p>
          <h2>{ur ? <>ہر معاملے کے لیے<br /><em>سوچ سمجھ کر رہنمائی۔</em></> : <>A considered approach<br /><em>to every matter.</em></>}</h2>
          <p>{ur
            ? 'گڑواہ لا چیمبرز لیہ اور ملتان سے جنوبی پنجاب میں ٹرائل اور اپیلیٹ پریکٹس کرتا ہے۔'
            : 'Garwah Law Chambers practises from Layyah and Multan, appearing in trial and appellate matters across South Punjab.'}</p>
          <Link className="portfolio-text-link" href="/about">{ur ? 'مزید جانیے' : 'Learn more'} <span aria-hidden="true">→</span></Link>
        </div>
        <div className="portfolio-home-about-note">
          <span className="portfolio-note-mark" aria-hidden="true">G</span>
          <p>{ur ? 'ہائی کورٹ وکیل · پنجاب' : 'Advocate High Court · Punjab'}</p>
        </div>
      </section>

      <section className="portfolio-steps">
        <div className="portfolio-section-heading">
          <p className="portfolio-eyebrow"><span /> {ur ? 'آغاز کیسے کریں' : 'A CLEAR START'}</p>
          <h2>{ur ? <>درست رہنمائی کے لیے<br /><em>واضح گفتگو سے آغاز کریں۔</em></> : <>A clear first step<br /><em>for your legal matter.</em></>}</h2>
        </div>
        <div className="portfolio-step-list">
          <article>
            <span>01</span>
            <div>
              <h3>{ur ? 'اپنا سوال بتائیں' : 'Share your enquiry'}</h3>
              <p>{ur ? 'اپنے معاملے کا مختصر تعارف دیں، عوامی پیغام میں حساس تفصیلات شامل نہ کریں۔' : 'Briefly describe what you need help with; avoid including sensitive details in a public message.'}</p>
            </div>
          </article>
          <article>
            <span>02</span>
            <div>
              <h3>{ur ? 'اہم معلومات جمع کریں' : 'Gather relevant information'}</h3>
              <p>{ur ? 'اہم تاریخوں، خطوط اور متعلقہ دستاویزات کو ترتیب سے رکھیں۔' : 'Keep important dates, correspondence, and related documents organized.'}</p>
            </div>
          </article>
          <article>
            <span>03</span>
            <div>
              <h3>{ur ? 'اگلے قدم پر بات کریں' : 'Discuss next steps'}</h3>
              <p>{ur ? 'اپنے معاملے کے حقائق کے مطابق اگلے اقدامات پر وکیل سے گفتگو کریں۔' : 'Discuss possible next steps with a lawyer based on the facts of your matter.'}</p>
            </div>
          </article>
        </div>
      </section>

      <section className="portfolio-faq">
        <p className="portfolio-eyebrow"><span /> {ur ? 'عام سوالات' : 'COMMON QUESTIONS'}</p>
        <h2>{ur ? 'ابتدائی معلومات' : 'Before you get in touch'}</h2>
        <details>
          <summary>{ur ? 'کن شعبوں میں پریکٹس ہے؟' : 'What areas does the chamber handle?'}</summary>
          <p>{ur ? 'فوجداری، دیوانی و مال گزاری، آئینی و سروس، عائلی، تجارتی و بینکاری، ملازمت و محنت، اور جانشینی و وراثت کے معاملات۔' : 'Criminal, civil and land revenue, constitutional and service, family, commercial and banking, employment and labour, and succession matters.'}</p>
        </details>
        <details>
          <summary>{ur ? 'رابطے سے پہلے کیا تیار رکھوں؟' : 'What should I prepare before contacting the chamber?'}</summary>
          <p>{ur ? 'اہم تاریخوں اور متعلقہ دستاویزات کی فہرست رکھیں۔ ابتدائی عوامی پیغام میں خفیہ یا حساس معلومات نہ بھیجیں۔' : 'Have a short timeline and relevant documents ready. Do not send confidential or sensitive information in an initial public message.'}</p>
        </details>
        <details>
          <summary>{ur ? 'کیا ویب سائٹ پر موجود معلومات قانونی مشورہ ہیں؟' : 'Is the information on this website legal advice?'}</summary>
          <p>{ur ? 'نہیں۔ یہ ویب سائٹ صرف عمومی معلومات فراہم کرتی ہے؛ کسی مخصوص معاملے کے لیے مستند وکیل سے مشورہ کریں۔' : 'No. This website provides general information only. Consult a qualified lawyer about a specific matter.'}</p>
        </details>
      </section>

      <section className="portfolio-home-contact">
        <p className="portfolio-eyebrow"><span /> {ur ? 'رابطہ' : 'GET IN TOUCH'}</p>
        <h2>{ur ? <>گفتگو سے<br /><em>آغاز کریں۔</em></> : <>Start with a<br /><em>conversation.</em></>}</h2>
        <p>{ur ? 'فون، واٹس ایپ یا فیس بک کے ذریعے چیمبر سے رابطہ کریں۔' : 'Call, message on WhatsApp, or connect through Facebook.'}</p>
        <PortfolioContactActions ur={ur} />
        <Link className="portfolio-primary" href="/contact">{ur ? 'رابطے کی تفصیل' : 'Contact the chamber'} <span aria-hidden="true">↗</span></Link>
      </section>
    </>
  );
}

export function PortfolioAbout() {
  const ur = usePortfolioLocale() === 'ur';
  return (
    <div className="portfolio-page">
      <PageIntro
        eyebrow={ur ? 'خاندانی روایت' : 'A FAMILY LEGACY'}
        title={ur ? <>بانی اور سینئر ایڈووکیٹ<br /><em>ماہر حبیب اللہ گڑواہ</em></> : <>Founder & Senior Advocate<br /><em>Maher Habib Ullah Garwah</em></>}
        lead={ur
          ? '1977 میں گڑواہ لا چیمبرز قائم کیے۔ ایڈووکیٹ ہائی کورٹ ماہر یاسر حبیب گڑواہ کے والد اور خاندان کی قانونی روایت کا اہم حصہ۔'
          : 'Established Garwah Law Chambers in 1977. Father of Advocate High Court Maher Yasir Habib Garwah and an important part of the family’s legal legacy.'}
      />
      <section className="portfolio-father-profile">
        <div className="portfolio-father-profile-image">
          <Image
            src="/senior-advocate-habib-ullah-garwah.jpg"
            alt="Founder and Senior Advocate Maher Habib Ullah Garwah"
            width={768}
            height={1009}
            sizes="(max-width: 760px) calc(100vw - 48px), 38vw"
          />
        </div>
        <div className="portfolio-father-profile-copy">
          <p className="portfolio-eyebrow"><span /> {ur ? 'خاندان اور قانون' : 'FAMILY & THE LAW'}</p>
          <p className="portfolio-father-kicker">{ur ? 'بانی اور سینئر ایڈووکیٹ' : 'FOUNDER & SENIOR ADVOCATE'}</p>
          <h2>{ur ? 'ماہر حبیب اللہ گڑواہ' : 'Maher Habib Ullah Garwah'}</h2>
          <p className="portfolio-father-script">
            {ur ? '1977 سے قانون کی خدمت، نسل در نسل۔' : 'A law chamber founded in 1977. A legacy carried forward.'}
          </p>
          <p>
            {ur
              ? 'ماہر حبیب اللہ گڑواہ، ایڈووکیٹ ہائی کورٹ ماہر یاسر حبیب گڑواہ کے والد اور گڑواہ لا چیمبرز کے بانی ہیں۔ ان کی فوجداری مقدمات میں وکالت اور قانونی خدمات خاندان کی اس روایت کا حصہ ہیں جو اب عدالت میں دوسری نسل تک جاری ہے۔'
              : 'Maher Habib Ullah Garwah is the father of Advocate High Court Maher Yasir Habib Garwah and the founder of Garwah Law Chambers. His criminal-trial advocacy and service to the law form part of a family tradition now carried into a second generation in court.'}
          </p>
          <Link className="portfolio-text-link" href="/experience">
            {ur ? 'ان کے تجربے اور اعزازات' : 'Read his experience and awards'} <span aria-hidden="true">→</span>
          </Link>
        </div>
      </section>
      <section className="portfolio-about-grid">
        <article className="portfolio-info-card">
          <span className="portfolio-info-icon"><PortfolioIcon name="work" /></span>
          <h2>{ur ? 'ماہر حبیب اللہ گڑواہ — تجربہ' : 'Experience — Maher Habib Ullah Garwah'}</h2>
          <ul className="portfolio-profile-list">
            {FATHER_EXPERIENCE.map((item) => <li key={item.en}>{ur ? item.ur : item.en}</li>)}
          </ul>
        </article>
        <article className="portfolio-info-card">
          <span className="portfolio-info-icon"><PortfolioIcon name="courthouse" /></span>
          <h2>{ur ? 'ماہر حبیب اللہ گڑواہ — اعزازات' : 'Awards & recognition — Maher Habib Ullah Garwah'}</h2>
          <ul className="portfolio-profile-list">
            {FATHER_AWARDS.map((award) => <li key={award.en}>{ur ? award.ur : award.en}</li>)}
          </ul>
        </article>
      </section>
      <PageIntro
        eyebrow={ur ? 'دوسری نسل' : 'THE SECOND GENERATION'}
        title={ur ? <>ایڈووکیٹ ہائی کورٹ<br /><em>ماہر یاسر حبیب گڑواہ</em></> : <>Advocate High Court<br /><em>Maher Yasir Habib Garwah</em></>}
        lead={ur
          ? 'ایڈووکیٹ ہائی کورٹ ماہر یاسر حبیب گڑواہ عدالت میں خاندان کی دوسری نسل کی نمائندگی کرتے ہیں۔ پنجاب بار کونسل میں 2015 اور لاہور ہائی کورٹ، ملتان بینچ میں 2017 سے اندراج۔'
          : 'Advocate High Court Maher Yasir Habib Garwah represents the family’s second generation in court. Enrolled with the Punjab Bar Council in 2015 and the Lahore High Court, Multan Bench, in 2017.'}
      />
      <section className="portfolio-experience-feature">
        <div className="portfolio-experience-image">
          <Image
            src="/advocate-portrait.png"
            alt={ur ? 'ایڈووکیٹ ہائی کورٹ ماہر یاسر حبیب گڑواہ' : 'Advocate High Court Maher Yasir Habib Garwah'}
            width={831}
            height={768}
            sizes="(max-width: 760px) calc(100vw - 48px), 54vw"
          />
          <span>{ur ? 'عدالت میں دوسری نسل · ماہر یاسر حبیب گڑواہ' : 'THE SECOND GENERATION · MAHER YASIR HABIB GARWAH'}</span>
        </div>
        <div className="portfolio-experience-copy">
          <p className="portfolio-eyebrow"><span /> {ur ? 'تعلیم، تجربہ اور وکالت' : 'EDUCATION, EXPERIENCE & ADVOCACY'}</p>
          <p className="portfolio-experience-script">
            {ur ? 'قانونی روایت کو آگے بڑھاتے ہوئے۔' : 'Carrying the legal tradition forward.'}
          </p>
          <p>
            {ur
              ? 'ماہر یاسر حبیب گڑواہ لیہ اور ملتان سے جنوبی پنجاب میں ٹرائل اور اپیلیٹ معاملات میں وکالت کرتے ہیں۔ ان کی تعلیم، پیشہ ورانہ اندراج اور تدریسی تجربہ ذیل میں درج ہے۔'
              : 'Maher Yasir Habib Garwah practises in trial and appellate matters across South Punjab from Layyah and Multan. His education, professional standing, and teaching experience are outlined below.'}
          </p>
          <div className="portfolio-experience-signoff">
            <span>{ur ? 'ایڈووکیٹ ہائی کورٹ' : 'ADVOCATE HIGH COURT'}</span>
            <strong>{ur ? 'ماہر یاسر حبیب گڑواہ' : 'Maher Yasir Habib Garwah'}</strong>
            <small>{ur ? 'عدالت میں خاندان کی دوسری نسل' : 'The family’s second generation in court'}</small>
          </div>
        </div>
      </section>
      <section className="portfolio-about-grid">
        <article className="portfolio-info-card">
          <span className="portfolio-info-icon"><PortfolioIcon name="education" /></span>
          <h2>{ur ? 'تعلیم' : 'Education'}</h2>
          <ul className="portfolio-profile-list">
            <li>{ur ? 'ایل ایل ایم، بی پی پی یونیورسٹی، برطانیہ (2017): تجارتی قانون، کارپوریٹ فنانس، چینی مالیات و سرمایہ کاری، اسلامی کاروباری قانون۔' : 'LL.M., BPP University, UK (2017): Commercial Law, Corporate Finance, Chinese Finance & Investment, and Islamic Business Law.'}</li>
            <li>{ur ? 'ایل ایل ایم مقالہ: سیٹی بجانے کے معاملے میں ملازمت کے معاہدوں میں ملازم اور آجر کے حقوق کا تحفظ۔' : 'LL.M. thesis: the protection of employee and employer rights in employment contracts in a whistle-blowing case.'}</li>
            <li>{ur ? 'ایل ایل بی، بہاؤالدین زکریا یونیورسٹی، ملتان (2014)' : 'LL.B., Bahauddin Zakariya University, Multan (2014)'}</li>
            <li>{ur ? 'بی اے، بہاؤالدین زکریا یونیورسٹی، ملتان (2011)' : 'B.A., Bahauddin Zakariya University, Multan (2011)'}</li>
          </ul>
        </article>
        <article className="portfolio-info-card">
          <span className="portfolio-info-icon"><PortfolioIcon name="courthouse" /></span>
          <h2>{ur ? 'تجربہ اور پیشہ ورانہ حیثیت' : 'Experience & professional standing'}</h2>
          <ul className="portfolio-profile-list">
            <li>{ur ? 'پنجاب بار کونسل — ایڈووکیٹ کے طور پر اندراج، 2015۔' : 'Punjab Bar Council — enrolled as an Advocate in 2015.'}</li>
            <li>{ur ? 'لاہور ہائی کورٹ، ملتان بینچ — ایڈووکیٹ ہائی کورٹ، 2017۔' : 'Lahore High Court, Multan Bench — Advocate High Court, 2017.'}</li>
            <li>{ur ? 'ہائی کورٹ بار ایسوسی ایشن، ملتان — ایگزیکٹو ممبر، 2018۔' : 'High Court Bar Association, Multan — Executive Member, 2018.'}</li>
            <li>{ur ? 'ڈسٹرکٹ بار ایسوسی ایشن، لیہ — ممبر، 2015 سے۔' : 'District Bar Association, Layyah — Member since 2015.'}</li>
          </ul>
        </article>
        <article className="portfolio-info-card">
          <span className="portfolio-info-icon"><PortfolioIcon name="work" /></span>
          <h2>{ur ? 'تدریس اور زبانیں' : 'Teaching & languages'}</h2>
          <ul className="portfolio-profile-list">
            <li>{ur ? 'گِلانی لا کالج، بی زیڈ یو، ملتان — قانون کے لیکچرار (2018؛ 2025–26)۔' : 'Gillani Law College, BZU, Multan — Lecturer in Law (2018; 2025–26).'}</li>
            <li>{ur ? 'اسکول آف لا اینڈ مینجمنٹ، ملتان — قانون کے لیکچرار، 2018۔' : 'School of Law & Management, Multan — Lecturer in Law, 2018.'}</li>
            <li>{ur ? 'ٹائمز یونیورسٹی — قانون کے لیکچرار، 2025۔' : 'Times University — Lecturer in Law, 2025.'}</li>
            <li>{ur ? 'انگریزی، اردو اور سرائیکی۔' : 'English, Urdu and Saraiki.'}</li>
          </ul>
        </article>
        <article className="portfolio-info-card">
          <span className="portfolio-info-icon"><PortfolioIcon name="courthouse" /></span>
          <h2>{ur ? 'عدالتی فورمز' : 'Forums of appearance'}</h2>
          <ul className="portfolio-profile-list">
            <li>{ur ? 'ڈسٹرکٹ کورٹس اور کورٹ آف سیشن، لیہ۔' : 'District Courts and Court of Session, Layyah.'}</li>
            <li>{ur ? 'لاہور ہائی کورٹ، ملتان بینچ۔' : 'Lahore High Court, Multan Bench.'}</li>
            <li>{ur ? 'بورڈ آف ریونیو پنجاب، فیملی کورٹس اور کنزیومر کورٹ۔' : 'Board of Revenue, Punjab; Family Courts; and Consumer Court.'}</li>
            <li>{ur ? 'بینکاری اور لیبر فورمز، ملتان۔' : 'Banking and Labour forums, Multan.'}</li>
          </ul>
        </article>
      </section>
      <section className="portfolio-steps">
        <div className="portfolio-section-heading">
          <p className="portfolio-eyebrow"><span /> {ur ? 'کام کا طریقہ' : 'WORK PROCESS'}</p>
          <h2>{ur ? <>معاملے کو سمجھ کر<br /><em>اگلے قدم کی منصوبہ بندی۔</em></> : <>Understand the matter.<br /><em>Plan the next steps.</em></>}</h2>
        </div>
        <div className="portfolio-step-list">
          <article>
            <span>01</span>
            <div>
              <h3>{ur ? 'ابتدائی گفتگو' : 'Initial consultation'}</h3>
              <p>{ur ? 'معاملے کا مختصر تعارف دیں؛ مفادات کے ٹکراؤ اور دستیابی کی جانچ کے بعد ہی وکالت قبول کی جا سکتی ہے۔' : 'Share a brief outline of the matter. Any engagement is subject to conflict checks and availability.'}</p>
            </div>
          </article>
          <article>
            <span>02</span>
            <div>
              <h3>{ur ? 'حقائق اور دستاویزات کا جائزہ' : 'Review facts and documents'}</h3>
              <p>{ur ? 'اہم تاریخوں، خطوط اور متعلقہ دستاویزات کو ترتیب سے دیکھ کر قانونی پوزیشن کا جائزہ لیا جاتا ہے۔' : 'Organize key dates and relevant records so the facts and legal position can be assessed.'}</p>
            </div>
          </article>
          <article>
            <span>03</span>
            <div>
              <h3>{ur ? 'اگلے اقدامات پر اتفاق' : 'Discuss next steps'}</h3>
              <p>{ur ? 'معاملے کے حقائق کے مطابق ممکنہ قانونی اقدامات، نمائندگی اور آئندہ پیش رفت پر گفتگو کی جاتی ہے۔' : 'Discuss possible legal steps, representation, and updates based on the facts of the matter.'}</p>
            </div>
          </article>
        </div>
      </section>
      <section className="portfolio-practice portfolio-about-practice">
        <div className="portfolio-section-heading">
          <p className="portfolio-eyebrow"><span /> {ur ? 'پریکٹس کے شعبے' : 'PARTICULARS OF PRACTICE'}</p>
          <h2>{ur ? <>جنوبی پنجاب میں<br /><em>وکالت اور نمائندگی۔</em></> : <>Advocacy across<br /><em>South Punjab.</em></>}</h2>
        </div>
        <div className="portfolio-practice-list">
          {PRACTICE_AREAS.map((area, index) => (
            <article key={area.title.en}>
              <span className="portfolio-number">{String(index + 1).padStart(2, '0')}</span>
              <div><h3>{ur ? area.title.ur : area.title.en}</h3><p>{ur ? area.description.ur : area.description.en}</p></div>
              <span className="portfolio-arrow" aria-hidden="true">↗</span>
            </article>
          ))}
        </div>
      </section>
      <section className="portfolio-about-preparation portfolio-chambers">
        <p className="portfolio-eyebrow"><span /> {ur ? 'چیمبرز اور رابطہ' : 'CHAMBERS & CONTACT'}</p>
        <h2>{ur ? 'لیہ اور ملتان میں' : 'Layyah & Multan'}</h2>
        <ul>
          {CHAMBERS.map((chamber) => <li key={chamber.en}>{ur ? chamber.ur : chamber.en}</li>)}
        </ul>
        <p dir="ltr"><a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> <span aria-hidden="true">·</span> <a href={`tel:${CONTACT_NUMBER}`}>{CONTACT_DISPLAY}</a></p>
      </section>
      <p className="portfolio-disclaimer">
        {ur
          ? 'یہ پروفائل پیشہ ورانہ تعارف کے لیے ہے۔ کسی مخصوص معاملے پر وکالت قبول کرنے سے پہلے مفادات کے ٹکراؤ اور دستیابی کی جانچ ضروری ہے۔'
          : 'This profile is for professional information. Any engagement is subject to conflict checks and availability.'}
      </p>
    </div>
  );
}

export function PortfolioExperience() {
  const ur = usePortfolioLocale() === 'ur';

  return (
    <div className="portfolio-page portfolio-experience-page">
      <PageIntro
        eyebrow={ur ? 'دو نسلوں کی قانونی روایت' : 'TWO GENERATIONS OF ADVOCACY'}
        title={ur ? <>تجربہ اور<br /><em>قانونی روایت</em></> : <>Experience &<br /><em>legal legacy.</em></>}
        lead={ur
          ? 'بانی اور سینئر ایڈووکیٹ ماہر حبیب اللہ گڑواہ کی 1977 سے خدمات، اور ایڈووکیٹ ہائی کورٹ ماہر یاسر حبیب گڑواہ کا عدالت میں دوسری نسل کا سفر۔'
          : 'Explore Founder and Senior Advocate Maher Habib Ullah Garwah’s work since 1977 and Advocate High Court Maher Yasir Habib Garwah’s second-generation career.'}
      />
      <section className="portfolio-experience-feature">
        <div className="portfolio-experience-image">
          <Image
            src="/senior-advocate-habib-ullah-garwah-at-lectern.jpg"
            alt="Founder and Senior Advocate Maher Habib Ullah Garwah speaking at a lectern"
            width={1152}
            height={768}
            sizes="(max-width: 760px) calc(100vw - 48px), 54vw"
            priority
          />
          <span>{ur ? 'بانی اور سینئر ایڈووکیٹ ماہر حبیب اللہ گڑواہ' : 'FOUNDER & SENIOR ADVOCATE MAHER HABIB ULLAH GARWAH'}</span>
        </div>
        <div className="portfolio-experience-copy">
          <p className="portfolio-eyebrow"><span /> {ur ? 'ایک خاندانی خراجِ تحسین' : 'A PERSONAL TRIBUTE'}</p>
          <p className="portfolio-experience-script">
            {ur ? '1977 سے قانون کی خدمت، نسل در نسل۔' : 'A law chamber founded in 1977. A legacy carried forward.'}
          </p>
          <p>
            {ur
              ? 'ماہر حبیب اللہ گڑواہ نے 1977 میں گڑواہ لا چیمبرز قائم کیے۔ وہ بانی اور سینئر ایڈووکیٹ ہیں، اور فوجداری مقدمات میں اپنی وکالت کے لیے معروف ہیں۔ ان کے صاحبزادے ایڈووکیٹ ہائی کورٹ ماہر یاسر حبیب گڑواہ عدالت میں خاندان کی دوسری نسل ہیں۔'
              : 'Maher Habib Ullah Garwah founded Garwah Law Chambers in 1977. As its Founder and Senior Advocate, he is recognized for criminal-trial advocacy. His son, Advocate High Court Maher Yasir Habib Garwah, represents the family’s second generation in court.'}
          </p>
          <p>
            {ur
              ? 'ان کی خدمات کو سپریم کورٹ کے بہترین وکیل ایوارڈ اور لیہ ای میڈیا ایسوسی ایشن (LEMA) کے ایوارڈ سے بھی سراہا گیا۔'
              : 'His work has also been recognized with the Supreme Court Best Lawyer Award and an award from Layyah E-Media Association (LEMA).'}
          </p>
          <div className="portfolio-experience-signoff">
            <span>{ur ? 'خراجِ تحسین کے ساتھ' : 'With respect and gratitude'}</span>
            <strong>{ur ? 'ماہر یاسر حبیب گڑواہ' : 'Maher Yasir Habib Garwah'}</strong>
            <small>{ur ? 'عدالت میں دوسری نسل · ایڈووکیٹ ہائی کورٹ' : 'Second generation in court · Advocate High Court'}</small>
          </div>
        </div>
      </section>
      <section className="portfolio-about-grid">
        <article className="portfolio-info-card">
          <span className="portfolio-info-icon"><PortfolioIcon name="work" /></span>
          <h2>{ur ? 'ماہر حبیب اللہ گڑواہ — تجربہ' : 'Experience — Maher Habib Ullah Garwah'}</h2>
          <ul className="portfolio-profile-list">
            {FATHER_EXPERIENCE.map((item) => <li key={item.en}>{ur ? item.ur : item.en}</li>)}
          </ul>
        </article>
        <article className="portfolio-info-card">
          <span className="portfolio-info-icon"><PortfolioIcon name="courthouse" /></span>
          <h2>{ur ? 'ماہر حبیب اللہ گڑواہ — اعزازات' : 'Awards & recognition — Maher Habib Ullah Garwah'}</h2>
          <ul className="portfolio-profile-list">
            {FATHER_AWARDS.map((award) => <li key={award.en}>{ur ? award.ur : award.en}</li>)}
          </ul>
        </article>
      </section>
      <section className="portfolio-experience-feature">
        <div className="portfolio-experience-image">
          <Image
            src="/advocate-portrait.png"
            alt={ur ? 'ایڈووکیٹ ہائی کورٹ ماہر یاسر حبیب گڑواہ' : 'Advocate High Court Maher Yasir Habib Garwah'}
            width={831}
            height={768}
            sizes="(max-width: 760px) calc(100vw - 48px), 54vw"
          />
          <span>{ur ? 'ایڈووکیٹ ہائی کورٹ ماہر یاسر حبیب گڑواہ' : 'ADVOCATE HIGH COURT MAHER YASIR HABIB GARWAH'}</span>
        </div>
        <div className="portfolio-experience-copy">
          <p className="portfolio-eyebrow"><span /> {ur ? 'دوسری نسل' : 'THE SECOND GENERATION'}</p>
          <p className="portfolio-experience-script">
            {ur ? 'عدالت میں ایک نئی نسل کا سفر۔' : 'A new generation carrying the work forward.'}
          </p>
          <p>
            {ur
              ? 'ایڈووکیٹ ہائی کورٹ ماہر یاسر حبیب گڑواہ خاندان کی قانونی روایت کو عدالت میں آگے بڑھاتے ہیں۔ پنجاب بار کونسل میں 2015 اور لاہور ہائی کورٹ، ملتان بینچ میں 2017 سے اندراج کے بعد، وہ جنوبی پنجاب میں ٹرائل اور اپیلیٹ معاملات میں وکالت کرتے ہیں۔'
              : 'Advocate High Court Maher Yasir Habib Garwah carries the family’s legal tradition into its second generation. Enrolled with the Punjab Bar Council in 2015 and the Lahore High Court, Multan Bench, in 2017, he practises in trial and appellate matters across South Punjab.'}
          </p>
          <div className="portfolio-experience-signoff">
            <span>{ur ? 'ایڈووکیٹ ہائی کورٹ' : 'ADVOCATE HIGH COURT'}</span>
            <strong>{ur ? 'ماہر یاسر حبیب گڑواہ' : 'Maher Yasir Habib Garwah'}</strong>
            <small>{ur ? 'عدالت میں خاندان کی دوسری نسل' : 'The family’s second generation in court'}</small>
          </div>
        </div>
      </section>
      <section className="portfolio-about-grid">
        <article className="portfolio-info-card">
          <span className="portfolio-info-icon"><PortfolioIcon name="work" /></span>
          <h2>{ur ? 'ماہر یاسر — پیشہ ورانہ تجربہ' : 'Professional experience — Maher Yasir Habib Garwah'}</h2>
          <ul className="portfolio-profile-list">
            {YASIR_EXPERIENCE.map((item) => <li key={item.en}>{ur ? item.ur : item.en}</li>)}
          </ul>
        </article>
        <article className="portfolio-info-card">
          <span className="portfolio-info-icon"><PortfolioIcon name="education" /></span>
          <h2>{ur ? 'تعلیم' : 'Education'}</h2>
          <ul className="portfolio-profile-list">
            <li>{ur ? 'ایل ایل ایم، بی پی پی یونیورسٹی، برطانیہ (2017)۔' : 'LL.M., BPP University, UK (2017).'}</li>
            <li>{ur ? 'ایل ایل بی، بہاؤالدین زکریا یونیورسٹی، ملتان (2014)۔' : 'LL.B., Bahauddin Zakariya University, Multan (2014).'}</li>
            <li>{ur ? 'بی اے، بہاؤالدین زکریا یونیورسٹی، ملتان (2011)۔' : 'B.A., Bahauddin Zakariya University, Multan (2011).'}</li>
          </ul>
        </article>
      </section>
      <div className="portfolio-experience-back">
        <Link className="portfolio-text-link" href="/about">
          {ur ? 'چیمبر اور خاندان کا تعارف' : 'About the chamber and family'} <span aria-hidden="true">→</span>
        </Link>
      </div>
    </div>
  );
}

export function PortfolioContact() {
  const ur = usePortfolioLocale() === 'ur';
  const [status, setStatus] = useState<
    'idle' | 'sending' | 'sent' | 'saved' | 'email_failed' | 'error' |
    'captcha_required' | 'captcha_unavailable' | 'rate_limited'
  >('idle');
  const [captchaSiteKey, setCaptchaSiteKey] = useState('');
  const [captchaChecked, setCaptchaChecked] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    async function loadCaptchaConfiguration() {
      try {
        const response = await fetch('/api/contact', { cache: 'no-store', signal: controller.signal });
        const result = await response.json() as { siteKey?: string };
        if (response.ok && typeof result.siteKey === 'string') setCaptchaSiteKey(result.siteKey);
      } catch {
        if (!controller.signal.aborted) setStatus('captcha_unavailable');
      } finally {
        if (!controller.signal.aborted) setCaptchaChecked(true);
      }
    }
    void loadCaptchaConfiguration();
    return () => controller.abort();
  }, []);

  async function submitContact(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const captchaToken = fields.get('cf-turnstile-response');
    if (!captchaSiteKey) {
      setStatus('captcha_unavailable');
      return;
    }
    if (typeof captchaToken !== 'string' || !captchaToken.trim()) {
      setStatus('captcha_required');
      return;
    }
    setStatus('sending');

    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: fields.get('name'),
          email: fields.get('email'),
          phone: fields.get('phone'),
          subject: fields.get('subject'),
          message: fields.get('message'),
          locale: ur ? 'ur' : 'en',
          captchaToken,
        }),
      });
      const result = await response.json() as { status?: string };

      if (result.status === 'sent' && response.ok) {
        form.reset();
        window.turnstile?.reset();
        setStatus('sent');
      } else if (result.status === 'email_not_configured') {
        form.reset();
        window.turnstile?.reset();
        setStatus('saved');
      } else if (result.status === 'email_failed') {
        form.reset();
        window.turnstile?.reset();
        setStatus('email_failed');
      } else if (response.status === 429) {
        setStatus('rate_limited');
      } else if (result.status === 'captcha_unavailable') {
        setStatus('captcha_unavailable');
      } else if (result.status === 'captcha_failed') {
        window.turnstile?.reset();
        setStatus('captcha_required');
      } else {
        setStatus('error');
      }
    } catch {
      setStatus('error');
    }
  }

  return (
    <div className="portfolio-page">
      {captchaSiteKey && (
        <Script
          src="https://challenges.cloudflare.com/turnstile/v0/api.js"
          strategy="afterInteractive"
        />
      )}
      <PageIntro
        eyebrow={ur ? 'رابطہ' : 'CONTACT'}
        title={ur ? <>چیمبر سے<br /><em>رابطہ کریں۔</em></> : <>Get in touch<br /><em>with the chamber.</em></>}
        lead={ur ? 'فارم پُر کریں یا فون اور واٹس ایپ کے ذریعے چیمبر سے رابطہ کریں۔ خفیہ معلومات یا دستاویزات نہ بھیجیں۔' : 'Use the enquiry form below, or contact the chamber by phone or WhatsApp. Do not send confidential information or documents.'}
      />
      <section className="portfolio-contact-card portfolio-contact-form-card">
        <div className="portfolio-contact-icon"><PortfolioIcon name="mail" /></div>
        <div>
          <p className="portfolio-eyebrow"><span /> {ur ? 'پیغام بھیجیں' : 'SEND AN ENQUIRY'}</p>
          <h2>{ur ? 'چیمبر سے رابطہ کریں' : 'Write to the chamber'}</h2>
          <p>{ur
            ? 'آپ کا پیغام نجی طور پر محفوظ ہوگا اور صرف CRM کا سپر ایڈمن اسے دیکھ سکے گا۔'
            : 'Your enquiry is stored privately and can only be viewed by the CRM Super Admin.'}</p>
          <form className="portfolio-contact-form" onSubmit={submitContact} dir={ur ? 'rtl' : 'ltr'}>
            <div className="portfolio-contact-form-grid">
              <label>
                {ur ? 'پورا نام' : 'Full name'}
                <input name="name" type="text" autoComplete="name" maxLength={120} required />
              </label>
              <label>
                {ur ? 'ای میل' : 'Email'}
                <input name="email" type="email" autoComplete="email" dir="ltr" maxLength={254} required />
              </label>
              <label>
                {ur ? 'فون نمبر (اختیاری)' : 'Phone (optional)'}
                <input name="phone" type="tel" autoComplete="tel" dir="ltr" maxLength={40} />
              </label>
              <label>
                {ur ? 'موضوع' : 'Subject'}
                <input name="subject" type="text" maxLength={160} required />
              </label>
              <label className="portfolio-contact-field-full">
                {ur ? 'پیغام' : 'Message'}
                <textarea name="message" rows={5} maxLength={5000} required />
              </label>
            </div>
            {captchaSiteKey && (
              <div
                className="cf-turnstile"
                data-sitekey={captchaSiteKey}
                data-action="contact"
                data-size="compact"
              />
            )}
            <p className="portfolio-contact-form-disclaimer">
              {ur
                ? 'یہ فارم عمومی استفسارات کے لیے ہے۔ مقدمے کی تفصیلات، خفیہ معلومات یا دستاویزات شامل نہ کریں۔ یہ پیغام وکیل اور مؤکل کا تعلق قائم نہیں کرتا۔'
                : 'Use this form for general enquiries only. Do not include case details, confidential information, or documents. Sending a message does not create a lawyer-client relationship.'}
            </p>
            <button
              className="portfolio-primary portfolio-contact-submit"
              type="submit"
              disabled={status === 'sending' || !captchaSiteKey}
            >
              {status === 'sending'
                ? (ur ? 'بھیجا جا رہا ہے…' : 'Sending…')
                : (ur ? 'پیغام بھیجیں' : 'Send enquiry')}
              <span aria-hidden="true">↗</span>
            </button>
            {status !== 'idle' && status !== 'sending' && (
              <p
                className={`portfolio-contact-form-status portfolio-contact-form-status-${status}`}
                role={status === 'error' || status === 'email_failed' || status === 'captcha_unavailable' ? 'alert' : 'status'}
                aria-live="polite"
              >
                {status === 'sent' && (ur ? 'آپ کا پیغام بھیج دیا گیا ہے۔' : 'Your enquiry was sent to the chamber.')}
                {status === 'saved' && (ur
                  ? 'آپ کا پیغام محفوظ ہو گیا ہے، لیکن ای میل اطلاع ابھی ترتیب نہیں دی گئی۔ فوری رابطے کے لیے فون یا واٹس ایپ کریں۔'
                  : 'Your enquiry was saved, but email notifications are not configured yet. Please call or WhatsApp for a timely response.')}
                {status === 'email_failed' && (ur
                  ? 'آپ کا پیغام محفوظ ہو گیا ہے، مگر ای میل اطلاع نہیں بھیجی جا سکی۔ براہِ کرم فون یا واٹس ایپ کریں۔'
                  : 'Your enquiry was saved, but the email notification could not be sent. Please call or WhatsApp.')}
                {status === 'error' && (ur
                  ? 'پیغام محفوظ نہیں ہو سکا۔ براہِ کرم دوبارہ کوشش کریں یا فون یا واٹس ایپ کریں۔'
                  : 'We could not save your enquiry. Please try again or call or WhatsApp the chamber.')}
                {status === 'captcha_required' && (ur
                  ? 'براہِ کرم انسانی تصدیق مکمل کریں۔'
                  : 'Please complete the human verification challenge before sending.')}
                {status === 'captcha_unavailable' && (ur
                  ? 'آن لائن فارم عارضی طور پر دستیاب نہیں۔ براہِ کرم فون یا واٹس ایپ کریں۔'
                  : 'The protected enquiry form is temporarily unavailable. Please call or WhatsApp the chamber.')}
                {status === 'rate_limited' && (ur
                  ? 'بہت زیادہ کوششیں ہوئیں۔ براہِ کرم کچھ دیر بعد دوبارہ کوشش کریں۔'
                  : 'Too many attempts. Please wait a moment before trying again.')}
              </p>
            )}
            {captchaChecked && !captchaSiteKey && status === 'idle' && (
              <p className="portfolio-contact-form-status portfolio-contact-form-status-error" role="status">
                {ur
                  ? 'آن لائن فارم عارضی طور پر دستیاب نہیں۔ براہِ کرم فون یا واٹس ایپ کریں۔'
                  : 'The protected enquiry form is temporarily unavailable. Please call or WhatsApp the chamber.'}
              </p>
            )}
          </form>
        </div>
      </section>
      <section className="portfolio-contact-card">
        <div className="portfolio-contact-icon"><PortfolioIcon name="conversation" /></div>
        <div>
          <p className="portfolio-eyebrow"><span /> {ur ? 'عوامی پروفائل' : 'PUBLIC PROFILE'}</p>
          <h2>{ur ? 'فیس بک پر پیغام بھیجیں' : 'Message on Facebook'}</h2>
          <p>{ur ? 'فیس بک پروفائل پر جا کر اپنے استفسار کے ساتھ رابطہ کریں۔' : 'Visit the Facebook profile to get in touch with your enquiry.'}</p>
          <a className="portfolio-primary" href={FACEBOOK_URL} target="_blank" rel="noopener noreferrer">
            {ur ? 'فیس بک پروفائل کھولیں' : 'Open Facebook profile'} <span aria-hidden="true">↗</span>
          </a>
        </div>
      </section>
      <section className="portfolio-contact-phone">
        <p className="portfolio-eyebrow"><span /> {ur ? 'فون اور واٹس ایپ' : 'CALL OR WHATSAPP'}</p>
        <h2 dir="ltr">{CONTACT_DISPLAY}</h2>
        <p>{ur ? 'براہِ راست کال کریں یا واٹس ایپ پر پیغام بھیجیں۔' : 'Call directly or start a WhatsApp conversation.'}</p>
        <PortfolioContactActions ur={ur} />
      </section>
      <section className="portfolio-about-preparation portfolio-chambers">
        <p className="portfolio-eyebrow"><span /> {ur ? 'چیمبرز' : 'CHAMBERS'}</p>
        <h2>{ur ? 'لیہ اور ملتان' : 'Layyah & Multan'}</h2>
        <ul>
          {CHAMBERS.map((chamber) => <li key={chamber.en}>{ur ? chamber.ur : chamber.en}</li>)}
        </ul>
        <p dir="ltr"><a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a></p>
      </section>
      <section className="portfolio-contact-note">
        <h2>{ur ? 'اہم بات' : 'A note on privacy'}</h2>
        <p>{ur
          ? 'فارم کے پیغامات چیمبر کے نجی ڈیٹا بیس میں محفوظ ہوتے ہیں اور صرف CRM کا سپر ایڈمن انہیں دیکھ سکتا ہے۔ اس عوامی ویب سائٹ پر مقدمات یا مؤکلوں کا ریکارڈ دستیاب نہیں۔'
          : 'Form submissions are stored in the chamber’s private database and are visible only to the CRM Super Admin. This public website does not display case or client records.'}</p>
      </section>
    </div>
  );
}

export function PortfolioBlog() {
  const ur = usePortfolioLocale() === 'ur';
  const featuredPost = BLOG_POSTS[0];
  const supportingPosts = BLOG_POSTS.slice(1);

  return (
    <div className="portfolio-page portfolio-blog-page">
      <PageIntro
        eyebrow={ur ? 'قانونی آگاہی' : 'LEGAL AWARENESS'}
        title={ur ? <>مضامین اور<br /><em>رہنمائی۔</em></> : <>Notes on law<br /><em>and preparation.</em></>}
        lead={ur ? 'قانونی معاملات کی تیاری اور دستاویزات کے بارے میں عمومی معلوماتی مضامین۔' : 'General informational articles on preparing for legal matters and organizing documents.'}
      />
      <article className="portfolio-blog-featured">
        <Link className="portfolio-blog-featured-image" href={`/blog/${featuredPost.slug}`}>
          <Image
            src={featuredPost.image}
            alt={ur ? featuredPost.imageAlt.ur : featuredPost.imageAlt.en}
            width={1400}
            height={900}
            sizes="(max-width: 760px) 100vw, 55vw"
            priority
          />
          <span>{ur ? 'نمایاں مضمون' : 'FEATURED ARTICLE'}</span>
        </Link>
        <div className="portfolio-blog-featured-copy">
          <p className="portfolio-blog-category">{ur ? featuredPost.category.ur : featuredPost.category.en}</p>
          <p className="portfolio-blog-kicker">{ur ? 'عمومی قانونی معلومات' : 'GENERAL LEGAL INFORMATION'}</p>
          <h2>
            <Link href={`/blog/${featuredPost.slug}`}>{ur ? featuredPost.title.ur : featuredPost.title.en}</Link>
          </h2>
          <p className="portfolio-blog-excerpt">{ur ? featuredPost.excerpt.ur : featuredPost.excerpt.en}</p>
          <Link className="portfolio-text-link" href={`/blog/${featuredPost.slug}`}>
            {ur ? 'مضمون پڑھیں' : 'Read the article'} <span aria-hidden="true">→</span>
          </Link>
        </div>
      </article>
      <div className="portfolio-blog-list-heading">
        <h2>{ur ? 'مزید مضامین' : 'More articles'}</h2>
        <span>{ur ? `${supportingPosts.length} مضامین` : `${supportingPosts.length} articles`}</span>
      </div>
      <section className="portfolio-blog-grid">
        {supportingPosts.map((post) => (
          <article className="portfolio-blog-card" key={post.slug}>
            <Link className="portfolio-blog-card-image" href={`/blog/${post.slug}`}>
              <Image
                src={post.image}
                alt={ur ? post.imageAlt.ur : post.imageAlt.en}
                width={720}
                height={450}
                sizes="(max-width: 600px) calc(100vw - 48px), (max-width: 1100px) 50vw, 540px"
              />
            </Link>
            <div className="portfolio-blog-card-copy">
              <p className="portfolio-blog-category">{ur ? post.category.ur : post.category.en}</p>
              <h2><Link href={`/blog/${post.slug}`}>{ur ? post.title.ur : post.title.en}</Link></h2>
              <p className="portfolio-blog-excerpt">{ur ? post.excerpt.ur : post.excerpt.en}</p>
              <Link className="portfolio-text-link" href={`/blog/${post.slug}`}>
                {ur ? 'مضمون پڑھیں' : 'Read article'} <span aria-hidden="true">→</span>
              </Link>
            </div>
          </article>
        ))}
      </section>
      <p className="portfolio-disclaimer">{ur
        ? 'یہ مضامین عمومی معلومات کے لیے ہیں، قانونی مشورہ نہیں۔ قانون اور طریقۂ کار مختلف ہو سکتے ہیں۔'
        : 'These articles are for general information only, not legal advice. Laws and procedures may vary.'}</p>
    </div>
  );
}

export function PortfolioBlogPost({ slug }: { slug: string }) {
  const ur = usePortfolioLocale() === 'ur';
  const post = BLOG_POSTS.find((item) => item.slug === slug);
  if (!post) return null;

  return (
    <article className="portfolio-page portfolio-article">
      <Link className="portfolio-back-link" href="/blog">{ur ? '← تمام مضامین' : '← All articles'}</Link>
      <PageIntro
        eyebrow={ur ? post.category.ur : post.category.en}
        title={ur ? post.title.ur : post.title.en}
        lead={ur ? post.excerpt.ur : post.excerpt.en}
      />
      <figure className="portfolio-article-cover">
        <Image
          src={post.image}
          alt={ur ? post.imageAlt.ur : post.imageAlt.en}
          width={1400}
          height={900}
          sizes="(max-width: 850px) 100vw, 850px"
          priority
        />
        <figcaption>
          {ur ? 'تصویر: ' : 'Photo via '}
          <a href="https://unsplash.com/license" target="_blank" rel="noopener noreferrer">Unsplash</a>
        </figcaption>
      </figure>
      <p className="portfolio-article-byline">
        {ur ? 'گڑواہ لا چیمبرز · عمومی معلومات' : 'Garwah Law Chambers · General information'}
      </p>
      <div className="portfolio-article-body">
        {(ur ? post.paragraphs.ur : post.paragraphs.en).map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
      </div>
      <p className="portfolio-disclaimer">{ur
        ? 'یہ مضمون عمومی معلومات کے لیے ہے، قانونی مشورہ نہیں۔ اپنے معاملے کے لیے مستند وکیل سے مشورہ کریں۔'
        : 'This article is general information, not legal advice. Consult a qualified lawyer about your matter.'}</p>
      <section className="portfolio-more-articles">
        <h2>{ur ? 'مزید پڑھیں' : 'Continue reading'}</h2>
        <div>
          {BLOG_POSTS.filter((item) => item.slug !== slug).slice(0, 2).map((item) => (
            <Link key={item.slug} href={`/blog/${item.slug}`}>
              <span>{ur ? item.category.ur : item.category.en}</span>
              <strong>{ur ? item.title.ur : item.title.en}</strong>
              <span aria-hidden="true">→</span>
            </Link>
          ))}
        </div>
      </section>
    </article>
  );
}
