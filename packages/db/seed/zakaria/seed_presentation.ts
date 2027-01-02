import 'dotenv/config';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';
import bcrypt from 'bcryptjs';
import {
  createAlert,
  prisma as defaultPrisma,
  type PrismaClient,
} from '../../src/index.js';

type CaregiverPerm = 'PRIMARY' | 'ATTENDANT' | 'FAMILY_VIEWER';

const BCRYPT_ROUNDS = 10;

const OLD_DEMO_PHONES = [
  '+8801755998877', // UI QA Patient
  '+8801799000111', // QA Patient
  '+8801900000099', // Demo Admin (Local)
  '+8801711223344',
  '+8801711223355',
  '+8801711223366',
  '+8801711223377',
  '+8801722334455',
  '+8801700000999', // Sagor Dev Patient (Demo)
];

function reqEnv(key: string): string {
  const val = process.env[key]?.trim();
  if (!val) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return val;
}

function dhakaLocalDate(daysOffset = 0): Date {
  const d = new Date(Date.now() + daysOffset * 86_400_000);
  const str = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
  return new Date(`${str}T00:00:00.000Z`);
}

function scheduledDateTimeToday(hhmm: string): Date {
  const str = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  return new Date(`${str}T${hhmm}:00+06:00`);
}

interface PatientSpec {
  key: string;
  name: string;
  phone: string;
  email: string;
  birthYear: number;
  bloodGroup: string;
  chronic: string[];
  timezone: string;
  emergencyPhone: string;
  doctor: string;
  diagnosis: string;
  meds: string[]; // exact brand.nameEn from verified MedEx BD catalog
  allergy?: { generic: string; note: string };
  lowStockBrand?: string;
  bp?: [number, number, number]; // systolic, diastolic, pulse
  sugar?: [number, 'FASTING' | 'AFTER_MEAL' | 'RANDOM'];
}

interface CaregiverSpec {
  key: string;
  name: string;
  phone: string;
  email: string;
  timezone: string;
  birthYear: number;
  bloodGroup: string;
  links: Array<{ patientKey: string; relation: string; permission: CaregiverPerm }>;
}

const PATIENTS: PatientSpec[] = [
  {
    key: 'p1',
    name: 'আব্দুর রহমান',
    phone: '+8801712304051', // QA sample patient (overridden from env if provided)
    email: 'abdur.rahman@carehub.local',
    birthYear: 1954,
    bloodGroup: 'B+',
    chronic: ['উচ্চ রক্তচাপ', 'ডায়াবেটিস', 'হৃদরোগ'],
    timezone: 'Asia/Dhaka',
    emergencyPhone: '+8801711203041',
    doctor: 'ডা. কামরুল হাসান (হৃদরোগ বিশেষজ্ঞ)',
    diagnosis: 'টাইপ-২ ডায়াবেটিস, উচ্চ রক্তচাপ ও পোস্ট-স্টেন্ট কেয়ার',
    meds: ['Clopid 75mg', 'Seclo 20mg', 'Comet 500mg', 'Amdocal 5mg', 'Rosuva 10mg'],
    allergy: { generic: 'Naproxen', note: 'তীব্র গ্যাস্ট্রিক জ্বালাপোড়া ও র‍্যাশ হয়' },
    lowStockBrand: 'Comet 500mg',
    bp: [148, 92, 78],
    sugar: [9.4, 'AFTER_MEAL'],
  },
  {
    key: 'p2',
    name: 'রাবেয়া খাতুন',
    phone: '+8801712304052',
    email: 'rabeya.khatun@carehub.local',
    birthYear: 1959,
    bloodGroup: 'O+',
    chronic: ['থাইরয়েড', 'ক্যালসিয়াম ঘাটতি'],
    timezone: 'Asia/Dhaka',
    emergencyPhone: '+8801711203041',
    doctor: 'ডা. ফারজানা নাসরিন (মেডিসিন)',
    diagnosis: 'হাইপোথাইরয়েডিজম ও অস্টিওপোরোসিস ঝুঁকি',
    meds: ['Thyrox 50mcg', 'Calbo 500mg', 'D-Rise 20000 IU'],
    allergy: { generic: 'Amoxicillin', note: 'চুলকানি ও ত্বকে লাল দাগ দেখা দেয়' },
    lowStockBrand: 'Thyrox 50mcg',
    bp: [126, 82, 74],
    sugar: [5.8, 'FASTING'],
  },
  {
    key: 'p3',
    name: 'মোঃ শফিকুল ইসলাম',
    phone: '+8801712304053',
    email: 'shafiqul.islam@carehub.local',
    birthYear: 1950,
    bloodGroup: 'A+',
    chronic: ['ডায়াবেটিস', 'ব্যথা'],
    timezone: 'Asia/Dhaka',
    emergencyPhone: '+8801711203041',
    doctor: 'ডা. মাহবুবুল আলম (ডায়াবেটোলজিস্ট)',
    diagnosis: 'ডায়াবেটিস ও হাঁটুর আর্থ্রাইটিস',
    meds: ['Ecosprin 75mg', 'Rolac 10mg', 'Bigmet 500mg', 'Pantonix 40mg'],
    lowStockBrand: 'Bigmet 500mg',
    bp: [138, 86, 80],
    sugar: [11.2, 'AFTER_MEAL'],
  },
  {
    key: 'p4',
    name: 'সালমা বেগম',
    phone: '+8801712304054',
    email: 'salma.begum@carehub.local',
    birthYear: 1962,
    bloodGroup: 'AB+',
    chronic: ['উচ্চ রক্তচাপ', 'গ্যাস্ট্রিক'],
    timezone: 'Asia/Dhaka',
    emergencyPhone: '+8801711203042',
    doctor: 'ডা. তানভীর আহমেদ (কার্ডিওলজি)',
    diagnosis: 'হাইপারটেনশন ও এসিডিটি',
    meds: ['Telma 40mg', 'Sergel 20mg', 'Atova 10mg'],
    bp: [152, 96, 84],
    sugar: [6.4, 'RANDOM'],
  },
  {
    key: 'p5',
    name: 'নজরুল ইসলাম',
    phone: '+8801712304055',
    email: 'nazrul.islam@carehub.local',
    birthYear: 1956,
    bloodGroup: 'O-',
    chronic: ['অ্যাজমা', 'অ্যালার্জি'],
    timezone: 'Asia/Dhaka',
    emergencyPhone: '+8801711203042',
    doctor: 'ডা. আসিফ চৌধুরী (বক্ষব্যাধি)',
    diagnosis: 'ব্রঙ্কিয়াল অ্যাজমা ও সিজনাল অ্যালার্জি',
    meds: ['Monas 10mg', 'Doxiva 400mg', 'Fexo 120mg'],
    bp: [122, 80, 76],
  },
  {
    key: 'p6',
    name: 'আমেনা খাতুন',
    phone: '+8801712304056',
    email: 'amena.khatun@carehub.local',
    birthYear: 1952,
    bloodGroup: 'B+',
    chronic: ['উচ্চ রক্তচাপ', 'ডায়াবেটিস'],
    timezone: 'Asia/Dhaka',
    emergencyPhone: '+8801711203043',
    doctor: 'ডা. শারমিন সুলতানা (মেডিসিন)',
    diagnosis: 'উচ্চ রক্তচাপ ও ডায়াবেটিস মেলিটাস',
    meds: ['Angilock 50mg', 'Secrin 2mg', 'Bisocor 5mg', 'Finix 20mg'],
    allergy: { generic: 'Ciprofloxacin', note: 'মাথা ঘোরা ও বমি ভাব হয়' },
    lowStockBrand: 'Secrin 2mg',
    bp: [134, 84, 72],
    sugar: [8.1, 'FASTING'],
  },
  {
    key: 'p7',
    name: 'আব্দুল হাই',
    phone: '+8801712304057',
    email: 'abdul.hai@carehub.local',
    birthYear: 1948,
    bloodGroup: 'A+',
    chronic: ['হৃদরোগ', 'কোলেস্টেরল'],
    timezone: 'Asia/Dhaka',
    emergencyPhone: '+8801711203043',
    doctor: 'ডা. রফিকুল করিম (হৃদরোগ)',
    diagnosis: 'ইসকেমিক হার্ট ডিজিজ ও ডিসলিপিডেমিয়া',
    meds: ['Anclog 75mg', 'Anzitor 10mg', 'Maxpro 20mg', 'Fusid 40mg'],
    bp: [144, 88, 68],
  },
  {
    key: 'p8',
    name: 'জোবেদা বেগম',
    phone: '+8801712304058',
    email: 'jobeda.begum@carehub.local',
    birthYear: 1961,
    bloodGroup: 'B-',
    chronic: ['ডায়াবেটিস', 'থাইরয়েড'],
    timezone: 'Asia/Dhaka',
    emergencyPhone: '+8801711203044',
    doctor: 'ডা. নাজমা আক্তার (এন্ডোক্রাইনোলজি)',
    diagnosis: 'টাইপ-২ ডায়াবেটিস ও থাইরয়েড',
    meds: ['Comet XR 500mg', 'Sitagil 50mg', 'Thyrox 50mcg'],
    bp: [128, 80, 75],
    sugar: [7.6, 'FASTING'],
  },
  {
    key: 'p9',
    name: 'মোহাম্মদ আলী',
    phone: '+8801712304059',
    email: 'mohammad.ali@carehub.local',
    birthYear: 1957,
    bloodGroup: 'O+',
    chronic: ['সংক্রমণ', 'গ্যাস্ট্রিক'],
    timezone: 'Asia/Dhaka',
    emergencyPhone: '+8801711203044',
    doctor: 'ডা. জাহিদুল ইসলাম (মেডিসিন)',
    diagnosis: 'শ্বাসনালীর সংক্রমণ ও বমি ভাব',
    meds: ['Zimax 500mg', 'Omidon 10mg', 'Napa 500mg'],
    bp: [118, 76, 86],
  },
  {
    key: 'p10',
    name: 'নূরজাহান বেগম',
    phone: '+8801712304060',
    email: 'nurjahan.begum@carehub.local',
    birthYear: 1964,
    bloodGroup: 'A-',
    chronic: ['উচ্চ রক্তচাপ', 'ব্যথা'],
    timezone: 'Asia/Dhaka',
    emergencyPhone: '+8801711203045',
    doctor: 'ডা. সাঈদা রহমান (মেডিসিন)',
    diagnosis: 'হাইপারটেনশন ও কোমর ব্যথা',
    meds: ['Olmecar 20mg', 'Flexi 100mg', 'Rabeca 20mg'],
    lowStockBrand: 'Olmecar 20mg',
    bp: [140, 90, 77],
  },
  {
    key: 'p11',
    name: 'কামাল উদ্দিন',
    phone: '+8801712304061',
    email: 'kamal.uddin@carehub.local',
    birthYear: 1953,
    bloodGroup: 'B+',
    chronic: ['ডায়াবেটিস', 'উচ্চ রক্তচাপ'],
    timezone: 'Asia/Dhaka',
    emergencyPhone: '+8801711203046',
    doctor: 'ডা. তারেক মাহমুদ (মেডিসিন)',
    diagnosis: 'ডায়াবেটিস ও রক্তচাপ নিয়ন্ত্রণ',
    meds: ['Emjard 10mg', 'Telmilock AM 5/40', 'Rosutin 10mg'],
    bp: [130, 82, 71],
    sugar: [6.9, 'FASTING'],
  },
  {
    key: 'p12',
    name: 'ফাতেমা জোহরা',
    phone: '+8801712304062',
    email: 'fatema.zohra@carehub.local',
    birthYear: 1966,
    bloodGroup: 'O+',
    chronic: ['অ্যালার্জি', 'মাইগ্রেন'],
    timezone: 'Asia/Dhaka',
    emergencyPhone: '+8801711203046',
    doctor: 'ডা. লুবনা ইয়াসমিন (নিউরোমেডিসিন)',
    diagnosis: 'মাইগ্রেন ও অ্যালার্জিক রাইনাইটিস',
    meds: ['Indever 10mg', 'Alatrol 10mg', 'Ace 500mg'],
    bp: [116, 74, 66],
  },
  {
    key: 'p13',
    name: 'হারুন অর রশিদ',
    phone: '+8801712304063',
    email: 'harun.rashid@carehub.local',
    birthYear: 1951,
    bloodGroup: 'AB+',
    chronic: ['ডায়াবেটিস', 'হৃদরোগ'],
    timezone: 'Asia/Dhaka',
    emergencyPhone: '+8801711203047',
    doctor: 'ডা. মিজানুর রহমান (কার্ডিওলজি)',
    diagnosis: 'ডায়াবেটিস ও করনারি আর্টারি ডিজিজ',
    meds: ['Dimerol 80mg', 'Bisocor 5mg', 'Carva 75mg', 'Lanso D 30mg'],
    bp: [136, 84, 70],
    sugar: [8.8, 'AFTER_MEAL'],
  },
  {
    key: 'p14',
    name: 'তাহমিনা আক্তার',
    phone: '+8801712304064',
    email: 'tahmina.akter@carehub.local',
    birthYear: 1970,
    bloodGroup: 'A+',
    chronic: ['ভিটামিন ঘাটতি', 'গ্যাস্ট্রিক'],
    timezone: 'Asia/Dhaka',
    emergencyPhone: '+8801711203047',
    doctor: 'ডা. সাদিয়া আফরিন (গাইনি ও মেডিসিন)',
    diagnosis: 'রক্তস্বল্পতা ও ভিটামিন ডি ঘাটতি',
    meds: ['Folison 5mg', 'Defrol 20000 IU', 'Famotack 20mg'],
    bp: [114, 72, 78],
  },
  {
    key: 'p15',
    name: 'মোস্তফা কামাল',
    phone: '+8801712304065',
    email: 'mostafa.kamal@carehub.local',
    birthYear: 1958,
    bloodGroup: 'O+',
    chronic: ['উচ্চ রক্তচাপ', 'কোলেস্টেরল'],
    timezone: 'Asia/Dhaka',
    emergencyPhone: '+8801711203048',
    doctor: 'ডা. ইমরান হোসেন (কার্ডিওলজি)',
    diagnosis: 'রক্তচাপ ও উচ্চ কোলেস্টেরল',
    meds: ['Bizoran 5/20', 'Lipicon 10mg', 'Motigut 10mg'],
    bp: [128, 84, 73],
  },
  {
    key: 'p16',
    name: 'রহিমা খাতুন',
    phone: '+8801712304066',
    email: 'rahima.khatun@carehub.local',
    birthYear: 1955,
    bloodGroup: 'B+',
    chronic: ['ডায়াবেটিস', 'ব্যথা'],
    timezone: 'Asia/Dhaka',
    emergencyPhone: '+8801711203049',
    doctor: 'ডা. শামীম রেজা (মেডিসিন)',
    diagnosis: 'টাইপ-২ ডায়াবেটিস ও স্নায়বিক ব্যথা',
    meds: ['Galvus 50mg', 'Informet 500mg', 'Osteo-D 20000 IU'],
    bp: [124, 78, 75],
    sugar: [7.2, 'FASTING'],
  },
  {
    key: 'p17',
    name: 'সিরাজুল হক',
    phone: '+8801712304067',
    email: 'sirajul.haque@carehub.local',
    birthYear: 1949,
    bloodGroup: 'A+',
    chronic: ['হৃদরোগ', 'উচ্চ রক্তচাপ'],
    timezone: 'Asia/Dhaka',
    emergencyPhone: '+8801711203050',
    doctor: 'ডা. আনোয়ারুল হক (হৃদরোগ)',
    diagnosis: 'হাইপারটেনশন ও হার্ট ফেইলিউর ফলোআপ',
    meds: ['Valsartil 80mg', 'Betaloc 50mg', 'Fusid 40mg'],
    lowStockBrand: 'Valsartil 80mg',
    bp: [162, 98, 88],
  },
  {
    key: 'p18',
    name: 'মরিয়ম বিবি',
    phone: '+8801712304068',
    email: 'morium.bibi@carehub.local',
    birthYear: 1960,
    bloodGroup: 'O+',
    chronic: ['অ্যালার্জি', 'গ্যাস্ট্রিক'],
    timezone: 'Asia/Dhaka',
    emergencyPhone: '+8801711203051',
    doctor: 'ডা. নুসরাত জাহান (মেডিসিন)',
    diagnosis: 'অ্যালার্জি ও পেটের জ্বালাপোড়া',
    meds: ['Montene 10mg', 'Neocilor 5mg', 'Losectil 20mg'],
    bp: [120, 78, 74],
  },
  {
    key: 'p19',
    name: 'আবু তাহের',
    phone: '+8801712304069',
    email: 'abu.taher@carehub.local',
    birthYear: 1963,
    bloodGroup: 'B+',
    chronic: ['ডায়াবেটিস', 'সংক্রমণ'],
    timezone: 'Asia/Dhaka',
    emergencyPhone: '+8801711203052',
    doctor: 'ডা. ফয়সাল আহমেদ (মেডিসিন)',
    diagnosis: 'প্রস্রাবের সংক্রমণ ও ডায়াবেটিস',
    meds: ['Ciprocin 500mg', 'Xinc 20mg', 'Comprid 80mg'],
    bp: [130, 82, 79],
    sugar: [10.5, 'AFTER_MEAL'],
  },
  {
    key: 'p20',
    name: 'হাসিনা বেগম',
    phone: '+8801712304070',
    email: 'hasina.begum@carehub.local',
    birthYear: 1968,
    bloodGroup: 'AB-',
    chronic: ['শ্বাসকষ্ট', 'গ্যাস্ট্রিক'],
    timezone: 'Asia/Dhaka',
    emergencyPhone: '+8801711203052',
    doctor: 'ডা. রেজওয়ানুল করিম (বক্ষব্যাধি)',
    diagnosis: 'সিওপিডি ও এসিড রিফ্লাক্স',
    meds: ['Brodil 4mg', 'Lumona 10mg', 'Eso 20mg'],
    bp: [124, 80, 76],
  },
];

const CAREGIVERS: CaregiverSpec[] = [
  {
    key: 'c1',
    name: 'রাশেদুল ইসলাম', // QA sample caregiver (expat in Riyadh, 3 patients!)
    phone: '+8801711203041',
    email: 'rashedul.islam@carehub.local',
    timezone: 'Asia/Riyadh',
    birthYear: 1986,
    bloodGroup: 'B+',
    links: [
      { patientKey: 'p1', relation: 'বাবা', permission: 'PRIMARY' },
      { patientKey: 'p2', relation: 'মা', permission: 'PRIMARY' },
      { patientKey: 'p3', relation: 'দাদা', permission: 'FAMILY_VIEWER' },
    ],
  },
  {
    key: 'c2',
    name: 'তানিয়া সুলতানা', // Dhaka corporate employee
    phone: '+8801711203042',
    email: 'tania.sultana@carehub.local',
    timezone: 'Asia/Dhaka',
    birthYear: 1990,
    bloodGroup: 'O+',
    links: [
      { patientKey: 'p4', relation: 'মা', permission: 'PRIMARY' },
      { patientKey: 'p5', relation: 'বাবা', permission: 'PRIMARY' },
    ],
  },
  {
    key: 'c3',
    name: 'মাহমুদুল হাসান', // Dubai expat
    phone: '+8801711203043',
    email: 'mahmudul.hasan@carehub.local',
    timezone: 'Asia/Dubai',
    birthYear: 1984,
    bloodGroup: 'A+',
    links: [
      { patientKey: 'p6', relation: 'মা', permission: 'PRIMARY' },
      { patientKey: 'p7', relation: 'বাবা', permission: 'ATTENDANT' },
    ],
  },
  {
    key: 'c4',
    name: 'ফারহানা ইয়াসমিন', // Registered nurse
    phone: '+8801711203044',
    email: 'farhana.yasmin@carehub.local',
    timezone: 'Asia/Dhaka',
    birthYear: 1992,
    bloodGroup: 'B-',
    links: [
      { patientKey: 'p8', relation: 'রোগীর নার্স', permission: 'ATTENDANT' },
      { patientKey: 'p9', relation: 'চাচা', permission: 'PRIMARY' },
      { patientKey: 'p1', relation: 'হোম নার্স', permission: 'ATTENDANT' },
    ],
  },
  {
    key: 'c5',
    name: 'সাব্বির আহমেদ', // London expat
    phone: '+8801711203045',
    email: 'sabbir.ahmed@carehub.local',
    timezone: 'Europe/London',
    birthYear: 1988,
    bloodGroup: 'O+',
    links: [
      { patientKey: 'p10', relation: 'মা', permission: 'PRIMARY' },
      { patientKey: 'p2', relation: 'খালা', permission: 'FAMILY_VIEWER' },
    ],
  },
  {
    key: 'c6',
    name: 'নুসরাত জাহান মিম', // Bank employee, Dhaka
    phone: '+8801711203046',
    email: 'nusrat.mim@carehub.local',
    timezone: 'Asia/Dhaka',
    birthYear: 1994,
    bloodGroup: 'A+',
    links: [
      { patientKey: 'p11', relation: 'বাবা', permission: 'PRIMARY' },
      { patientKey: 'p12', relation: 'বড় বোন', permission: 'PRIMARY' },
    ],
  },
  {
    key: 'c7',
    name: 'শাকিল মাহমুদ', // Engineer, Dhaka
    phone: '+8801711203047',
    email: 'shakil.mahmud@carehub.local',
    timezone: 'Asia/Dhaka',
    birthYear: 1989,
    bloodGroup: 'AB+',
    links: [
      { patientKey: 'p13', relation: 'বাবা', permission: 'PRIMARY' },
      { patientKey: 'p14', relation: 'স্ত্রী', permission: 'PRIMARY' },
    ],
  },
  {
    key: 'c8',
    name: 'রুবাইয়া চৌধুরী', // Riyadh expat
    phone: '+8801711203048',
    email: 'rubaiya.chowdhury@carehub.local',
    timezone: 'Asia/Riyadh',
    birthYear: 1991,
    bloodGroup: 'O+',
    links: [
      { patientKey: 'p15', relation: 'বাবা', permission: 'PRIMARY' },
      { patientKey: 'p4', relation: 'খালা', permission: 'FAMILY_VIEWER' },
    ],
  },
  {
    key: 'c9',
    name: 'আরিফুল ইসলাম', // Teacher, Chattogram
    phone: '+8801711203049',
    email: 'ariful.islam@carehub.local',
    timezone: 'Asia/Dhaka',
    birthYear: 1985,
    bloodGroup: 'B+',
    links: [
      { patientKey: 'p16', relation: 'মা', permission: 'PRIMARY' },
      { patientKey: 'p6', relation: 'ফুফু', permission: 'FAMILY_VIEWER' },
    ],
  },
  {
    key: 'c10',
    name: 'মেহেদী হাসান', // Dubai expat
    phone: '+8801711203050',
    email: 'mehedi.hasan@carehub.local',
    timezone: 'Asia/Dubai',
    birthYear: 1987,
    bloodGroup: 'A+',
    links: [
      { patientKey: 'p17', relation: 'বাবা', permission: 'PRIMARY' },
      { patientKey: 'p7', relation: 'চাচা', permission: 'FAMILY_VIEWER' },
    ],
  },
  {
    key: 'c11',
    name: 'সুমি আক্তার', // Family member / caregiver
    phone: '+8801711203051',
    email: 'sumi.akter@carehub.local',
    timezone: 'Asia/Dhaka',
    birthYear: 1993,
    bloodGroup: 'O-',
    links: [
      { patientKey: 'p18', relation: 'মা', permission: 'PRIMARY' },
      { patientKey: 'p10', relation: 'নানি', permission: 'ATTENDANT' },
    ],
  },
  {
    key: 'c12',
    name: 'নাঈমুর রহমান', // London expat
    phone: '+8801711203052',
    email: 'naimur.rahman@carehub.local',
    timezone: 'Europe/London',
    birthYear: 1988,
    bloodGroup: 'B+',
    links: [
      { patientKey: 'p19', relation: 'বাবা', permission: 'PRIMARY' },
      { patientKey: 'p20', relation: 'মা', permission: 'PRIMARY' },
    ],
  },
];

export async function seedPresentation(client: PrismaClient = defaultPrisma) {
  // 1. Read Owner Admin & QA sample credentials strictly from env (never hardcoded)
  const owner1Phone = reqEnv('OWNER_ADMIN_1_PHONE');
  const owner1Email = reqEnv('OWNER_ADMIN_1_EMAIL');
  const owner1Password = reqEnv('OWNER_ADMIN_1_PASSWORD');

  const owner2Phone = reqEnv('OWNER_ADMIN_2_PHONE');
  const owner2Email = reqEnv('OWNER_ADMIN_2_EMAIL');
  const owner2Password = reqEnv('OWNER_ADMIN_2_PASSWORD');

  const qaCaregiverPhone = process.env.QA_SAMPLE_CAREGIVER_PHONE?.trim() || CAREGIVERS[0].phone;
  const qaCaregiverEmail = process.env.QA_SAMPLE_CAREGIVER_EMAIL?.trim() || CAREGIVERS[0].email;
  const qaCaregiverPassword = reqEnv('QA_SAMPLE_CAREGIVER_PASSWORD');

  const qaPatientPhone = process.env.QA_SAMPLE_PATIENT_PHONE?.trim() || PATIENTS[0].phone;
  const qaPatientEmail = process.env.QA_SAMPLE_PATIENT_EMAIL?.trim() || PATIENTS[0].email;
  const qaPatientPassword = reqEnv('QA_SAMPLE_PATIENT_PASSWORD');

  CAREGIVERS[0].phone = qaCaregiverPhone;
  CAREGIVERS[0].email = qaCaregiverEmail;
  PATIENTS[0].phone = qaPatientPhone;
  PATIENTS[0].email = qaPatientEmail;

  const owner1Hash = await bcrypt.hash(owner1Password, BCRYPT_ROUNDS);
  const owner2Hash = await bcrypt.hash(owner2Password, BCRYPT_ROUNDS);
  const qaCaregiverHash = await bcrypt.hash(qaCaregiverPassword, BCRYPT_ROUNDS);
  const qaPatientHash = await bcrypt.hash(qaPatientPassword, BCRYPT_ROUNDS);
  const randomSeedHash = await bcrypt.hash(crypto.randomBytes(18).toString('base64url'), BCRYPT_ROUNDS);

  // 2. Verify catalog exists (never mutate or delete catalog!)
  const brands = await client.brand.findMany({
    where: { isActive: true },
    include: { ingredients: { include: { generic: true } } },
  });
  const generics = await client.generic.findMany();
  const brandByName = new Map(brands.map((b) => [b.nameEn, b]));
  const genericByName = new Map(generics.map((g) => [g.nameEn, g]));

  if (brands.length === 0 || generics.length === 0) {
    throw new Error('Catalog is empty! Seed/restore generics and brands before running presentation seed.');
  }

  // 3. Upsert 2 Owner Admins (isTestData: false, SUPER_ADMIN)
  const zakariaAdmin = await client.user.upsert({
    where: { phone: owner1Phone },
    update: {
      name: 'জাকারিয়া তানিম',
      email: owner1Email,
      passwordHash: owner1Hash,
      role: 'ADMIN',
      adminSubRole: 'SUPER_ADMIN',
      adminPermissions: [],
      isTestData: false,
      isActive: true,
      mustChangePassword: false,
      failedLoginCount: 0,
      lockedUntil: null,
      timezone: 'Asia/Dhaka',
      language: 'bn',
    },
    create: {
      name: 'জাকারিয়া তানিম',
      phone: owner1Phone,
      email: owner1Email,
      passwordHash: owner1Hash,
      role: 'ADMIN',
      adminSubRole: 'SUPER_ADMIN',
      adminPermissions: [],
      isTestData: false,
      isActive: true,
      mustChangePassword: false,
      timezone: 'Asia/Dhaka',
      language: 'bn',
      consentVersion: '1.0',
      consentAcceptedAt: new Date(),
    },
  });

  await client.user.upsert({
    where: { phone: owner2Phone },
    update: {
      name: 'সাগর আহমেদ',
      email: owner2Email,
      passwordHash: owner2Hash,
      role: 'ADMIN',
      adminSubRole: 'SUPER_ADMIN',
      adminPermissions: [],
      isTestData: false,
      isActive: true,
      mustChangePassword: false,
      failedLoginCount: 0,
      lockedUntil: null,
      timezone: 'Asia/Dhaka',
      language: 'bn',
    },
    create: {
      name: 'সাগর আহমেদ',
      phone: owner2Phone,
      email: owner2Email,
      passwordHash: owner2Hash,
      role: 'ADMIN',
      adminSubRole: 'SUPER_ADMIN',
      adminPermissions: [],
      isTestData: false,
      isActive: true,
      mustChangePassword: false,
      timezone: 'Asia/Dhaka',
      language: 'bn',
      consentVersion: '1.0',
      consentAcceptedAt: new Date(),
    },
  });

  // 4. Clean out ALL old demo/QA users AND prior presentation isTestData users (never touch Owner Admins or catalog!)
  const keepAdminPhones = new Set([owner1Phone, owner2Phone]);
  const staleUsers = await client.user.findMany({
    where: {
      phone: { notIn: [...keepAdminPhones] },
      OR: [
        { isTestData: true },
        { phone: { in: OLD_DEMO_PHONES } },
        { name: { contains: 'Demo', mode: 'insensitive' } },
        { name: { contains: 'QA ', mode: 'insensitive' } },
        { name: { contains: 'ডেমো' } },
      ],
    },
    select: { id: true, role: true },
  });

  if (staleUsers.length > 0) {
    const staleIds = staleUsers.map((u) => u.id);
    const oldDemoAdminIds = staleUsers.filter((u) => u.role === 'ADMIN').map((u) => u.id);
    await client.$transaction(async (tx) => {
      // Preserve catalog verification audit logs created by old Demo Admin
      if (oldDemoAdminIds.length > 0) {
        await tx.auditLog.updateMany({
          where: { actorId: { in: oldDemoAdminIds }, entityType: { in: ['catalog_verification', 'interaction_rules'] } },
          data: { actorId: zakariaAdmin.id },
        });
      }
      await tx.prescription.deleteMany({ where: { createdBy: { in: staleIds } } });
      await tx.vitalsLog.deleteMany({ where: { loggedBy: { in: staleIds } } });
      await tx.auditLog.deleteMany({ where: { actorId: { in: staleIds } } });
      await tx.user.deleteMany({ where: { id: { in: staleIds } } });
    });
  }

  // 5. Create 20 realistic Bangladeshi patients (isTestData: true)
  const patientMap = new Map<string, { id: string; spec: PatientSpec }>();
  for (const p of PATIENTS) {
    const created = await client.user.create({
      data: {
        name: p.name,
        phone: p.phone,
        email: p.email,
        passwordHash: p.key === 'p1' ? qaPatientHash : randomSeedHash,
        role: 'PATIENT',
        timezone: p.timezone,
        language: 'bn',
        isActive: true,
        isTestData: true,
        mustChangePassword: false,
        birthYear: p.birthYear,
        bloodGroup: p.bloodGroup,
        chronicConditions: p.chronic,
        emergencyContactPhone: p.emergencyPhone,
        missedAlertAfterMinutes: 30,
        defaultRefillThresholdDays: 5,
        consentVersion: '1.0',
        consentAcceptedAt: new Date(),
      },
    });
    patientMap.set(p.key, { id: created.id, spec: p });
  }

  // 6. Create 12 realistic Bangladeshi caregivers (isTestData: true)
  const caregiverMap = new Map<string, { id: string; spec: CaregiverSpec }>();
  for (const c of CAREGIVERS) {
    const created = await client.user.create({
      data: {
        name: c.name,
        phone: c.phone,
        email: c.email,
        passwordHash: c.key === 'c1' ? qaCaregiverHash : randomSeedHash,
        role: 'CAREGIVER',
        timezone: c.timezone,
        language: 'bn',
        isActive: true,
        isTestData: true,
        mustChangePassword: false,
        birthYear: c.birthYear,
        bloodGroup: c.bloodGroup,
        missedAlertAfterMinutes: 30,
        defaultRefillThresholdDays: 5,
        consentVersion: '1.0',
        consentAcceptedAt: new Date(),
      },
    });
    caregiverMap.set(c.key, { id: created.id, spec: c });
  }

  // 7. Create Caregiver-Patient links
  let linksCount = 0;
  const primaryCaregiverByPatient = new Map<string, string>();
  for (const c of CAREGIVERS) {
    const cg = caregiverMap.get(c.key)!;
    for (const ln of c.links) {
      const pt = patientMap.get(ln.patientKey)!;
      await client.caregiverLink.create({
        data: {
          patientId: pt.id,
          caregiverId: cg.id,
          relation: ln.relation,
          permission: ln.permission,
          status: 'approved',
        },
      });
      if (ln.permission === 'PRIMARY' && !primaryCaregiverByPatient.has(ln.patientKey)) {
        primaryCaregiverByPatient.set(ln.patientKey, cg.id);
      }
      linksCount++;
    }
  }

  // 8. Seed Prescriptions, Schedules, Today's Doses, Allergies, Vitals, and Alerts
  const todayDate = dhakaLocalDate(0);
  const startDate = dhakaLocalDate(-14);

  let prescriptionsCount = 0;
  let schedulesCount = 0;
  let dosesCount = 0;
  let vitalsCount = 0;
  let allergiesCount = 0;
  let alertsCount = 0;

  const slotPresets = [
    { key: 'morning_before', time: '07:30', label: 'সকাল (খাবার আগে)' },
    { key: 'morning_after', time: '08:30', label: 'সকাল (খাবার পরে)' },
    { key: 'noon_after', time: '14:00', label: 'দুপুর (খাবার পরে)' },
    { key: 'night_after', time: '21:00', label: 'রাত (খাবার পরে)' },
    { key: 'bedtime', time: '22:00', label: 'রাত (ঘুমানোর আগে)' },
  ];

  for (let pIdx = 0; pIdx < PATIENTS.length; pIdx++) {
    const spec = PATIENTS[pIdx];
    const pt = patientMap.get(spec.key)!;
    const creatorId = primaryCaregiverByPatient.get(spec.key) ?? pt.id;

    // Prescription
    const rx = await client.prescription.create({
      data: {
        patientId: pt.id,
        createdBy: creatorId,
        doctorName: spec.doctor,
        diagnosis: spec.diagnosis,
        prescribedDate: startDate,
        notes: 'নিয়মিত সময়ে ওষুধ গ্রহণ ও মাসে একবার ফলোআপ করুন।',
        status: 'active',
      },
    });
    prescriptionsCount++;

    // Extra historical prescription for sample QA patient p1
    if (spec.key === 'p1') {
      await client.prescription.create({
        data: {
          patientId: pt.id,
          createdBy: creatorId,
          doctorName: 'ডা. মইনুল ইসলাম (মেডিসিন)',
          diagnosis: 'নিয়মিত রুটিন চেকআপ ও রক্তচাপ পর্যবেক্ষণ',
          prescribedDate: dhakaLocalDate(-45),
          notes: 'লবণ কম খাওয়া এবং প্রতিদিন ৩০ মিনিট হাঁটার পরামর্শ।',
          status: 'completed',
        },
      });
      prescriptionsCount++;
    }

    // Allergy
    if (spec.allergy) {
      const gen = genericByName.get(spec.allergy.generic);
      if (gen) {
        await client.patientAllergy.create({
          data: {
            patientId: pt.id,
            genericId: gen.id,
            reactionNote: spec.allergy.note,
          },
        });
        allergiesCount++;
      }
    }

    // Schedules & Today's Doses
    const schedByBrand = new Map<string, string>();
    for (let mIdx = 0; mIdx < spec.meds.length; mIdx++) {
      const brandName = spec.meds[mIdx];
      const brand = brandByName.get(brandName);
      if (!brand) continue;

      const slot = slotPresets[mIdx % slotPresets.length];
      const isLowStock = spec.lowStockBrand === brandName;
      const stockCount = isLowStock ? 3 : 20 + ((pIdx + mIdx) % 15);
      const unit = brand.dosageForm === 'capsule' ? 'ক্যাপসুল' : brand.dosageForm === 'syrup' ? 'চামচ' : 'ট্যাবলেট';

      const sched = await client.schedule.create({
        data: {
          prescriptionId: rx.id,
          patientId: pt.id,
          brandId: brand.id,
          dosageQty: 1,
          dosageUnit: unit,
          scheduleType: slot.key.includes('before') || slot.key.includes('after') ? 'meal_relative' : 'fixed_time',
          timeSlots: [slot],
          startDate,
          stockCount,
          refillThresholdDays: 5,
          refillAlertedAt: isLowStock ? new Date() : null,
          graceMinutes: 30,
          status: 'active',
        },
      });
      schedByBrand.set(brandName, sched.id);
      schedulesCount++;

      // Today's dose status mix
      const status =
        mIdx === 0 ? 'taken' : mIdx === 1 && pIdx % 3 === 0 ? 'missed' : mIdx === 2 && pIdx % 4 === 1 ? 'taken_late' : 'pending';
      const doseLog = await client.doseLog.create({
        data: {
          scheduleId: sched.id,
          scheduleVersion: 1,
          patientId: pt.id,
          localScheduledDate: todayDate,
          slotKey: slot.key,
          scheduledAt: scheduledDateTimeToday(slot.time),
          status,
          takenAt: status === 'taken' || status === 'taken_late' ? new Date() : null,
          takenByUserId: status === 'taken' || status === 'taken_late' ? creatorId : null,
          stockDeducted: status === 'taken' || status === 'taken_late' ? 1 : 0,
          missedAlertedAt: status === 'missed' ? new Date() : null,
        },
      });
      dosesCount++;

      // Low-stock REFILL alert
      if (isLowStock) {
        for (const recipientId of new Set([pt.id, creatorId])) {
          await createAlert(client, {
            recipientId,
            patientId: pt.id,
            scheduleId: sched.id,
            type: 'REFILL',
            severity: 'YELLOW',
            dedupeKey: `REFILL:${pt.id}:${sched.id}:${recipientId}`,
            titleBn: `ওষুধ ফুরিয়ে আসছে: ${brand.nameBn}`,
            titleEn: `Refill Soon: ${brand.nameEn}`,
            messageBn: `${brand.nameBn}-এর মজুদ মাত্র ${stockCount}টি বাকি আছে। দ্রুত সংগ্রহ করে রাখুন।`,
            messageEn: `${brand.nameEn} has only ${stockCount} left in stock. Please refill soon.`,
          });
          alertsCount++;
        }
      }

      // Missed dose alert
      if (status === 'missed') {
        for (const recipientId of new Set([pt.id, creatorId])) {
          await createAlert(client, {
            recipientId,
            patientId: pt.id,
            doseLogId: doseLog.id,
            scheduleId: sched.id,
            type: 'MISSED_L1',
            severity: 'YELLOW',
            dedupeKey: `MISSED_L1:${pt.id}:${doseLog.id}:${recipientId}`,
            titleBn: `ওষুধ মিস হয়েছে: ${brand.nameBn}`,
            titleEn: `Missed Dose: ${brand.nameEn}`,
            messageBn: `${spec.name}-এর আজকের ${brand.nameBn} ডোজটি নির্ধারিত সময়ে নেওয়া হয়নি।`,
            messageEn: `${spec.name} missed the scheduled ${brand.nameEn} dose today.`,
          });
          alertsCount++;
        }
      }
    }

    // Verified Drug-Interaction Alerts for realistic safety scenarios
    const recipients = [...new Set([pt.id, creatorId])];
    if (spec.key === 'p1' && schedByBrand.has('Clopid 75mg') && schedByBrand.has('Seclo 20mg')) {
      for (const recipientId of recipients) {
        await createAlert(client, {
          recipientId,
          patientId: pt.id,
          scheduleId: schedByBrand.get('Clopid 75mg')!,
          secondaryScheduleId: schedByBrand.get('Seclo 20mg')!,
          type: 'INTERACTION',
          severity: 'RED',
          dedupeKey: `INTERACTION:${pt.id}:clopid-seclo:${recipientId}`,
          titleBn: 'ওষুধের ইন্টারঅ্যাকশন: Clopidogrel + Omeprazole',
          titleEn: 'Drug Interaction: Clopidogrel + Omeprazole',
          messageBn: 'Omeprazole-এর কারণে Clopidogrel-এর কার্যকারিতা কমে যেতে পারে। চিকিৎসককে জানিয়ে বিকল্প গ্যাস্ট্রিকের ওষুধ ব্যবহারের বিষয়ে পরামর্শ নিন। [যাচাইকৃত সতর্কতা]',
          messageEn: 'Omeprazole can significantly reduce the antiplatelet effect of Clopidogrel. Consult your doctor for an alternative PPI. [Verified alert]',
        });
        alertsCount++;
      }
    }

    if (spec.key === 'p3' && schedByBrand.has('Ecosprin 75mg') && schedByBrand.has('Rolac 10mg')) {
      for (const recipientId of recipients) {
        await createAlert(client, {
          recipientId,
          patientId: pt.id,
          scheduleId: schedByBrand.get('Ecosprin 75mg')!,
          secondaryScheduleId: schedByBrand.get('Rolac 10mg')!,
          type: 'INTERACTION',
          severity: 'RED',
          dedupeKey: `INTERACTION:${pt.id}:aspirin-ketorolac:${recipientId}`,
          titleBn: 'ওষুধের ইন্টারঅ্যাকশন: Aspirin + Ketorolac',
          titleEn: 'Drug Interaction: Aspirin + Ketorolac',
          messageBn: 'গুরুতর পাকস্থলী ও অন্ত্রের রক্তক্ষরণের ঝুঁকি থাকে। জরুরিভাবে চিকিৎসকের সাথে কথা বলুন; একসাথে নেবেন না। [যাচাইকৃত সতর্কতা]',
          messageEn: 'Major risk of severe gastrointestinal bleeding. Contact a doctor immediately; do not take together. [Verified alert]',
        });
        alertsCount++;
      }
    }

    if (spec.key === 'p19' && schedByBrand.has('Ciprocin 500mg') && schedByBrand.has('Xinc 20mg')) {
      for (const recipientId of recipients) {
        await createAlert(client, {
          recipientId,
          patientId: pt.id,
          scheduleId: schedByBrand.get('Ciprocin 500mg')!,
          secondaryScheduleId: schedByBrand.get('Xinc 20mg')!,
          type: 'INTERACTION',
          severity: 'YELLOW',
          dedupeKey: `INTERACTION:${pt.id}:cipro-zinc:${recipientId}`,
          titleBn: 'ওষুধের ইন্টারঅ্যাকশন: Ciprofloxacin + Zinc Sulfate',
          titleEn: 'Drug Interaction: Ciprofloxacin + Zinc Sulfate',
          messageBn: 'জিংক একসাথে খেলে Ciprofloxacin অ্যান্টিবায়োটিক ঠিকমতো শোষিত হয় না। জিংক খাওয়ার কমপক্ষে ২ ঘণ্টা আগে বা ৬ ঘণ্টা পরে অ্যান্টিবায়োটিক খান। [যাচাইকৃত সতর্কতা]',
          messageEn: 'Zinc binds Ciprofloxacin in the gut and reduces antibiotic absorption. Separate by at least 2–6 hours. [Verified alert]',
        });
        alertsCount++;
      }
    }

    // Vitals (BP & Blood Sugar) — plus an extra historical reading for p1
    if (spec.bp || spec.sugar) {
      const systolic = spec.bp?.[0] ?? null;
      const diastolic = spec.bp?.[1] ?? null;
      const pulse = spec.bp?.[2] ?? null;
      const sugarVal = spec.sugar?.[0] ?? null;
      const sugarCtx = spec.sugar?.[1] ?? null;
      const abnormal = Boolean((systolic && systolic >= 145) || (sugarVal && sugarVal >= 10.0));

      await client.vitalsLog.create({
        data: {
          patientId: pt.id,
          loggedBy: creatorId,
          systolicBp: systolic,
          diastolicBp: diastolic,
          pulseBpm: pulse,
          bloodSugarMmol: sugarVal,
          measurementContext: sugarCtx,
          isAbnormal: abnormal,
          note: abnormal ? 'স্বাভাবিকের চেয়ে বেশি — চিকিৎসকের পরামর্শ অনুযায়ী পর্যবেক্ষণ করুন।' : 'স্বাভাবিক মাত্রা।',
          measuredAt: new Date(Date.now() - 2 * 3_600_000),
        },
      });
      vitalsCount++;

      if (spec.key === 'p1') {
        await client.vitalsLog.create({
          data: {
            patientId: pt.id,
            loggedBy: creatorId,
            systolicBp: 136,
            diastolicBp: 86,
            pulseBpm: 74,
            bloodSugarMmol: 7.4,
            measurementContext: 'FASTING',
            isAbnormal: false,
            note: 'সকালের খালি পেটের রিডিং।',
            measuredAt: new Date(Date.now() - 26 * 3_600_000),
          },
        });
        vitalsCount++;
      }

      if (abnormal) {
        for (const recipientId of recipients) {
          await createAlert(client, {
            recipientId,
            patientId: pt.id,
            type: 'VITAL_ALERT',
            severity: 'RED',
            dedupeKey: `VITAL:${pt.id}:today:${recipientId}`,
            titleBn: `স্বাস্থ্য সতর্কতা: ${spec.name}`,
            titleEn: `Vital Alert: ${spec.name}`,
            messageBn: `${systolic ? `রক্তচাপ ${systolic}/${diastolic} mmHg` : ''}${systolic && sugarVal ? ' · ' : ''}${sugarVal ? `সুগার ${sugarVal} mmol/L` : ''} — স্বাভাবিকের চেয়ে বেশি পাওয়া গেছে।`,
            messageEn: `${systolic ? `BP ${systolic}/${diastolic} mmHg` : ''}${systolic && sugarVal ? ' · ' : ''}${sugarVal ? `Blood sugar ${sugarVal} mmol/L` : ''} — above normal range.`,
          });
          alertsCount++;
        }
      }
    }
  }

  return {
    oldUsersRemoved: staleUsers.length,
    ownerAdmins: 2,
    patients: PATIENTS.length,
    caregivers: CAREGIVERS.length,
    links: linksCount,
    prescriptions: prescriptionsCount,
    schedules: schedulesCount,
    doses: dosesCount,
    vitals: vitalsCount,
    allergies: allergiesCount,
    alerts: alertsCount,
    catalogGenerics: generics.length,
    catalogBrands: brands.length,
  };
}

const isDirectRun =
  typeof process.argv[1] === 'string' && pathToFileURL(process.argv[1]).href === import.meta.url;

if (isDirectRun) {
  seedPresentation()
    .then((summary) => {
      console.log('Presentation seed completed:', JSON.stringify(summary, null, 2));
    })
    .catch((err) => {
      console.error('Presentation seed failed:', err instanceof Error ? err.message : err);
      process.exit(1);
    })
    .finally(async () => {
      await defaultPrisma.$disconnect();
    });
}
