import core20Raw from "../../data/treatments.json";
import type { TreatmentCategory } from "../../lib/types";

export interface TreatmentSeedItem {
  id: string;
  name: string;
  specialty: string;
  category: TreatmentCategory;
  sensitive: boolean;
  basePrice: number;
  breakdown: {
    consultation: number;
    diagnostics: number;
    procedure: number;
    medicines: number;
    followUp: number;
  };
  typicalStayDays: number;
  pmjayCovered: boolean;
  coveredShare: number;
  provenance: "official" | "modeled";
  isCore20: boolean;
  priorityHbp: boolean;
  suggestedSearchTerm: string;
  hbpPackageCode: string;
  hbpProcedureCode: string;
  hbpJustification: string;
}

const CORE_META: Record<
  string,
  {
    pkg: string;
    code: string;
    just: string;
    term: string;
    category: TreatmentCategory;
  }
> = {
  "trt-01": { pkg: "OPD-GM", code: "GM-OPD-01", just: "Outpatient physician consultation (not an inpatient PM-JAY package).", term: "General medicine OPD consultation", category: "consultation" },
  "trt-02": { pkg: "RAD-MRI", code: "RD-MRI-01", just: "Standalone outpatient MRI neuroimaging unless bundled in IPD admission.", term: "MRI brain spine scan", category: "diagnostic" },
  "trt-03": { pkg: "RAD-CT", code: "RD-CT-01", just: "Diagnostic chest/abdomen CT scan benchmarked against public radiology schedule.", term: "CT scan thorax abdomen", category: "diagnostic" },
  "trt-04": { pkg: "SG-01", code: "GS-APP-01", just: "Maps to PM-JAY laparoscopic appendectomy surgical package.", term: "Appendicectomy laparoscopic", category: "procedure" },
  "trt-05": { pkg: "OB-01", code: "OG-DEL-01", just: "Maps to institutional normal vaginal delivery inpatient package.", term: "Normal delivery obstetric", category: "procedure" },
  "trt-06": { pkg: "OB-02", code: "OG-LSC-01", just: "Maps to lower-segment caesarean section (LSCS) maternal package.", term: "Caesarean section LSCS", category: "procedure" },
  "trt-07": { pkg: "OR-01", code: "OR-TKR-01", just: "Maps to unilateral total knee replacement arthroplasty with implant cap.", term: "Total knee replacement arthroplasty", category: "procedure" },
  "trt-08": { pkg: "EY-01", code: "OP-CAT-01", just: "Maps to phacoemulsification cataract extraction with foldable IOL.", term: "Cataract phacoemulsification IOL", category: "procedure" },
  "trt-09": { pkg: "CD-01", code: "MC-PTC-01", just: "Maps to coronary angioplasty PTCA with drug-eluting stent.", term: "PTCA coronary angioplasty stent", category: "procedure" },
  "trt-10": { pkg: "NP-01", code: "MN-DIA-01", just: "Maps to per-session maintenance hemodialysis under PM-JAY nephrology.", term: "Hemodialysis peritoneal dialysis", category: "procedure" },
  "trt-11": { pkg: "OR-02", code: "OR-ORF-01", just: "Maps to open reduction internal fixation (ORIF) long-bone plating.", term: "Open reduction internal fixation fracture", category: "procedure" },
  "trt-12": { pkg: "SG-02", code: "GS-CHO-01", just: "Maps to laparoscopic cholecystectomy for symptomatic gallstones.", term: "Laparoscopic cholecystectomy gallbladder", category: "procedure" },
  "trt-13": { pkg: "SG-03", code: "GS-HER-01", just: "Maps to open/laparoscopic hernioplasty with polypropylene mesh.", term: "Inguinal hernia mesh hernioplasty", category: "procedure" },
  "trt-14": { pkg: "UR-01", code: "SU-URS-01", just: "Maps to ureteroscopic lithotripsy (URSL) stone fragmentation package.", term: "URSL ureteroscopic kidney stone", category: "procedure" },
  "trt-15": { pkg: "GM-01", code: "MG-FEV-01", just: "Maps to acute febrile illness / severe dengue inpatient ward care.", term: "Acute febrile illness dengue ward", category: "inpatient" },
  "trt-16": { pkg: "EN-01", code: "SL-TON-01", just: "Maps to bilateral tonsillectomy ENT inpatient procedure package.", term: "Tonsillectomy adenoidectomy ENT", category: "procedure" },
  "trt-17": { pkg: "DN-01", code: "DN-RCT-01", just: "Standard adult endodontic root canal therapy and crown benchmark.", term: "Root canal dental extraction", category: "procedure" },
  "trt-18": { pkg: "PD-01", code: "MP-NIC-01", just: "Maps to per-day neonatal ICU stabilization multiplied by 3-day stay.", term: "NICU neonatal intensive care", category: "inpatient" },
  "trt-19": { pkg: "NR-01", code: "MN-STR-01", just: "Maps to acute ischemic stroke thrombolysis/stabilization ICU package.", term: "Acute cerebrovascular accident stroke", category: "inpatient" },
  "trt-20": { pkg: "CD-DIAG", code: "CD-WKP-01", just: "Outpatient ECHO/ECG/PFT workup benchmark (standalone diagnostic).", term: "Echocardiography ECG treadmill PFT", category: "diagnostic" },
};

const CORE_20_IDS = new Set(Object.keys(CORE_META));

type ExtraTuple = [
  id: string,
  name: string,
  specialty: string,
  basePrice: number,
  stay: number,
  pmjay: boolean,
  share: number,
  pkg: string,
  code: string,
  priority: boolean,
  just: string,
  category?: TreatmentCategory,
  sensitive?: boolean
];

const EXTRA_80: ExtraTuple[] = [
  // Cardiology (7)
  ["trt-21", "Coronary Angiography (CAG Diagnostic)", "Cardiology", 14500, 1, true, 0.76, "CD-02", "MC-CAG-01", true, "Maps to diagnostic selective coronary angiography daycare/short-stay package.", "diagnostic"],
  ["trt-22", "Single-Chamber Permanent Pacemaker Implant", "Cardiology", 88000, 3, true, 0.78, "CD-03", "MC-PAC-01", true, "Maps to permanent pacemaker implantation with pulse generator device.", "procedure"],
  ["trt-23", "Dual-Chamber Permanent Pacemaker Implant", "Cardiology", 128000, 4, true, 0.78, "CD-04", "MC-PAC-02", false, "Maps to dual-chamber DDD pacemaker cardiac rhythm device package.", "procedure"],
  ["trt-24", "Coronary Artery Bypass Grafting (CABG)", "Cardiology", 165000, 8, true, 0.80, "CD-05", "SV-CAB-01", true, "Maps to open coronary artery bypass graft surgery CTVS package.", "procedure"],
  ["trt-25", "Heart Valve Replacement (Single Valve)", "Cardiology", 158000, 8, true, 0.79, "CD-06", "SV-VLV-01", false, "Maps to prosthetic mitral or aortic single-valve replacement surgery.", "procedure"],
  ["trt-26", "Acute Heart Failure / Pulmonary Edema ICU (4 Days)", "Cardiology", 42000, 4, true, 0.70, "CD-07", "MC-ICU-01", false, "Maps to acute decompensated cardiac ICU medical management package.", "inpatient"],
  ["trt-27", "ASD / VSD Device Closure (Congenital Heart)", "Cardiology", 118000, 3, true, 0.76, "CD-08", "MC-ASD-01", false, "Maps to percutaneous atrial/ventricular septal defect device closure.", "procedure"],

  // General Surgery (10)
  ["trt-28", "Umbilical / Ventral Hernia Repair with Mesh", "General Surgery", 38000, 3, true, 0.75, "SG-04", "GS-VHR-01", true, "Maps to ventral or incisional hernia mesh repair surgical package.", "procedure"],
  ["trt-29", "Haemorrhoidectomy (Piles Surgery / Stapler)", "General Surgery", 26000, 2, true, 0.74, "SG-05", "GS-HEM-01", true, "Maps to surgical haemorrhoidectomy anorectal procedure package.", "procedure"],
  ["trt-30", "Fistulectomy / Anal Fissure Surgery", "General Surgery", 22000, 2, true, 0.73, "SG-06", "GS-FIS-01", false, "Maps to surgical excision of perianal fistula tract.", "procedure"],
  ["trt-31", "Hydrocele Repair (Eversion of Sac)", "General Surgery", 16500, 1, true, 0.74, "SG-07", "GS-HYD-01", true, "Maps to unilateral scrotal hydrocele surgery.", "procedure"],
  ["trt-32", "Thyroidectomy (Hemi / Subtotal)", "General Surgery", 46000, 4, true, 0.75, "SG-08", "GS-THY-01", true, "Maps to open partial/total thyroid gland excision package.", "procedure"],
  ["trt-33", "Breast Lump Excision (Fibroadenoma Biopsy)", "General Surgery", 18000, 1, true, 0.72, "SG-09", "GS-BRS-01", true, "Maps to surgical excision of benign breast lesion with histopathology.", "procedure"],
  ["trt-34", "Perforated Ulcer / Exploratory Laparotomy", "General Surgery", 58000, 6, true, 0.76, "SG-10", "GS-LAP-01", false, "Maps to emergency exploratory laparotomy and perforation closure.", "procedure"],
  ["trt-35", "Varicose Veins Endovenous / Stripping", "General Surgery", 36000, 2, true, 0.73, "SG-11", "GS-VAR-01", false, "Maps to saphenofemoral ligation / endovenous thermal ablation.", "procedure"],
  ["trt-36", "Diabetic Foot Debridement & Wound Care", "General Surgery", 24000, 4, true, 0.70, "SG-12", "GS-DBF-01", true, "Maps to surgical debridement and necrotic tissue management.", "inpatient"],
  ["trt-37", "Mastectomy (Modified Radical Breast Surgery)", "General Surgery", 54000, 5, true, 0.76, "SG-13", "SO-MAS-01", false, "Maps to surgical oncology breast tumour resection with nodal dissection.", "procedure"],

  // Orthopedics (8)
  ["trt-38", "Total Hip Replacement (THR Unilateral)", "Orthopedics", 132000, 6, true, 0.77, "OR-03", "OR-THR-01", true, "Maps to cemented/uncemented unilateral total hip arthroplasty.", "procedure"],
  ["trt-39", "ACL Ligament Reconstruction (Arthroscopic)", "Orthopedics", 64000, 3, true, 0.75, "OR-04", "OR-ACL-01", true, "Maps to arthroscopic anterior cruciate ligament graft reconstruction.", "procedure"],
  ["trt-40", "Lumbar Discectomy / Spine Decompression", "Orthopedics", 74000, 5, true, 0.76, "OR-05", "OR-DSC-01", true, "Maps to lumbar laminectomy and nerve root decompression package.", "procedure"],
  ["trt-41", "Femur / Hip Interlocking Nail Fixation", "Orthopedics", 48000, 5, true, 0.75, "OR-06", "OR-FMN-01", false, "Maps to closed reduction intramedullary nail fixation of femur shaft.", "procedure"],
  ["trt-42", "Implant Removal Surgery (Orthopedic Plate/Nail)", "Orthopedics", 19000, 1, true, 0.74, "OR-07", "OR-IMR-01", false, "Maps to scheduled orthopedic hardware extraction post-union.", "procedure"],
  ["trt-43", "Closed Reduction & POP Cast (Forearm/Ankle)", "Orthopedics", 8500, 0, true, 0.68, "OR-08", "OR-POP-01", true, "Maps to day-care fracture manipulation under anaesthesia and cast.", "procedure"],
  ["trt-44", "Knee Arthroscopy (Diagnostic / Meniscectomy)", "Orthopedics", 36000, 2, true, 0.74, "OR-09", "OR-ART-01", false, "Maps to arthroscopic partial meniscectomy or loose body removal.", "procedure"],
  ["trt-45", "Shoulder Rotator Cuff / Dislocation Repair", "Orthopedics", 58000, 3, true, 0.74, "OR-10", "OR-SHD-01", false, "Maps to Bankart / rotator cuff surgical stabilization.", "procedure"],

  // Gynecology & Obstetrics (8)
  ["trt-46", "Total Abdominal / Laparoscopic Hysterectomy", "Gynecology & Obstetrics", 48000, 4, true, 0.76, "OB-03", "OG-HYS-01", true, "Maps to benign uterus hysterectomy surgical package.", "procedure"],
  ["trt-47", "Dilation & Curettage (D&C Diagnostic/Incomplete)", "Gynecology & Obstetrics", 12500, 1, true, 0.72, "OB-04", "OG-DAC-01", true, "Maps to uterine cavity evacuation / endometrial diagnostic curettage.", "procedure"],
  ["trt-48", "Ovarian Cystectomy (Laparoscopic)", "Gynecology & Obstetrics", 42000, 3, true, 0.75, "OB-05", "OG-OVC-01", true, "Maps to laparoscopic ovarian cyst excision preserving ovarian tissue.", "procedure"],
  ["trt-49", "Ectopic Pregnancy Emergency Surgery", "Gynecology & Obstetrics", 44000, 4, true, 0.76, "OB-06", "OG-ECT-01", false, "Maps to ruptured/unruptured ectopic gestation salpingectomy package.", "procedure"],
  ["trt-50", "Fibroid Removal (Myomectomy)", "Gynecology & Obstetrics", 52000, 4, true, 0.75, "OB-07", "OG-MYO-01", false, "Maps to uterine fibroid enucleation surgery.", "procedure"],
  ["trt-51", "Pregnancy Antenatal Package (Visits + USG + Labs)", "Gynecology & Obstetrics", 9500, 0, false, 0, "OPD-ANC", "OG-ANC-01", false, "Illustrative reference price — outpatient antenatal checkup & ultrasound bundle.", "course"],
  ["trt-52", "High-Risk Pregnancy / Preeclampsia Stabilization", "Gynecology & Obstetrics", 26000, 3, true, 0.70, "OB-08", "OG-HRP-01", false, "Maps to inpatient antenatal hypertension stabilization care.", "inpatient"],
  ["trt-53", "Tubectomy / Laparoscopic Sterilization", "Gynecology & Obstetrics", 11000, 1, true, 0.74, "OB-09", "OG-TUB-01", false, "Maps to female interval laparoscopic sterilization procedure.", "procedure"],

  // Ophthalmology (6)
  ["trt-54", "SICS Cataract Surgery (Small Incision + IOL)", "Ophthalmology", 11000, 0, true, 0.76, "EY-02", "OP-SIC-01", true, "Maps to manual small-incision cataract surgery under PM-JAY eye care.", "procedure"],
  ["trt-55", "Glaucoma Trabeculectomy Surgery", "Ophthalmology", 21000, 1, true, 0.74, "EY-03", "OP-TRB-01", true, "Maps to filtration trabeculectomy to lower intraocular pressure.", "procedure"],
  ["trt-56", "Retinal Laser Photocoagulation (Diabetic Retinopathy)", "Ophthalmology", 9500, 0, true, 0.72, "EY-04", "OP-PRP-01", false, "Maps to pan-retinal photocoagulation laser session.", "procedure"],
  ["trt-57", "Vitrectomy (Retinal Detachment / Haemorrhage)", "Ophthalmology", 54000, 2, true, 0.76, "EY-05", "OP-VIT-01", false, "Maps to pars plana vitrectomy with silicone oil or gas tamponade.", "procedure"],
  ["trt-58", "Pterygium Excision with Conjunctival Graft", "Ophthalmology", 11500, 0, true, 0.73, "EY-06", "OP-PTE-01", false, "Maps to ocular surface pterygium excision + autograft.", "procedure"],
  ["trt-59", "Squint (Strabismus) Correction Surgery", "Ophthalmology", 22000, 1, true, 0.73, "EY-07", "OP-SQT-01", false, "Maps to extraocular muscle alignment surgery.", "procedure"],

  // Urology & Nephrology (9)
  ["trt-60", "PCNL Kidney Stone Surgery (Large/Staghorn)", "Urology", 49000, 3, true, 0.76, "UR-02", "SU-PCN-01", true, "Maps to percutaneous nephrolithotomy tract kidney stone extraction.", "procedure"],
  ["trt-61", "TURP Prostate Surgery (Benign Enlargement)", "Urology", 45000, 3, true, 0.76, "UR-03", "SU-TRP-01", true, "Maps to transurethral resection of prostate endoscopic package.", "procedure"],
  ["trt-62", "DJ Stent Placement / Removal (Cystoscopic)", "Urology", 14000, 1, true, 0.74, "UR-04", "SU-DJS-01", true, "Maps to cystoscopic double-J ureteral stent insertion or removal.", "procedure"],
  ["trt-63", "ESWL Shockwave Lithotripsy (Non-Invasive Stone)", "Urology", 22000, 0, true, 0.74, "UR-05", "SU-ESW-01", false, "Maps to extracorporeal shockwave renal stone fragmentation session.", "procedure"],
  ["trt-64", "Circumcision / Phimosis Surgery", "Urology", 13000, 0, true, 0.72, "UR-06", "SU-CIR-01", false, "Maps to surgical circumcision daycare procedure.", "procedure"],
  ["trt-65", "AV Fistula Creation (For Dialysis Access)", "Nephrology", 19500, 1, true, 0.74, "NP-02", "SU-AVF-01", true, "Maps to radiocephalic or brachiocephalic arteriovenous fistula creation.", "procedure"],
  ["trt-66", "Permacath / Tunnelled Dialysis Catheter Insertion", "Nephrology", 18000, 1, true, 0.73, "NP-03", "MN-PRM-01", false, "Maps to fluoroscopy-guided tunnelled central venous dialysis catheter.", "procedure"],
  ["trt-67", "Acute Kidney Injury (AKI) Ward Stabilization (4 Days)", "Nephrology", 28000, 4, true, 0.68, "NP-04", "MN-AKI-01", false, "Maps to acute renal failure inpatient fluid & metabolic care.", "inpatient"],
  ["trt-68", "Urethral Stricture Optical Internal Urethrotomy", "Urology", 25000, 2, true, 0.74, "UR-07", "SU-OIU-01", false, "Maps to endoscopic visual internal urethrotomy (OIU).", "procedure"],

  // Neurology & Brain (6)
  ["trt-69", "EEG & Nerve Conduction Study (NCS) Workup", "Neurology", 4200, 0, false, 0, "OPD-NEU", "NR-EEG-01", false, "Illustrative reference price — outpatient neuro-electrophysiology test for seizures & neuropathy.", "diagnostic"],
  ["trt-70", "Status Epilepticus / Severe Seizure ICU (3 Days)", "Neurology", 36000, 3, true, 0.68, "NR-02", "MN-EPI-01", true, "Maps to refractory seizure emergency ICU management.", "inpatient"],
  ["trt-71", "Head Trauma / Subdural Haematoma Craniotomy", "Neurology", 98000, 7, true, 0.77, "NR-03", "SN-CRN-01", true, "Maps to emergency neurosurgical burr-hole/craniotomy evacuation.", "procedure"],
  ["trt-72", "VP Shunt Placement (Hydrocephalus)", "Neurology", 54000, 5, true, 0.75, "NR-04", "SN-VPS-01", false, "Maps to ventriculoperitoneal CSF shunt surgical implantation.", "procedure"],
  ["trt-73", "Guillain-Barré Syndrome (GBS) Neurology Ward Care", "Neurology", 64000, 7, true, 0.68, "NR-05", "MN-GBS-01", false, "Maps to acute inflammatory neuropathy inpatient monitoring care.", "inpatient"],
  ["trt-74", "Chronic Migraine & Vertigo Specialist Workup", "Neurology", 2800, 0, false, 0, "OPD-MIG", "NR-MIG-01", false, "Illustrative reference price — outpatient neurology consultation plus visual/balance screening.", "consultation"],

  // Pulmonology & TB / Chest (6)
  ["trt-75", "Severe Pneumonia / COPD Exacerbation Ward (5 Days)", "Pulmonology", 24000, 5, true, 0.68, "PL-01", "MP-PNE-01", true, "Maps to community-acquired pneumonia / acute COPD exacerbation IPD care.", "inpatient"],
  ["trt-76", "Acute Asthma / Respiratory Distress HDU (3 Days)", "Pulmonology", 19000, 3, true, 0.67, "PL-02", "MP-AST-01", true, "Maps to acute severe asthma inpatient oxygen & nebulization stabilization.", "inpatient"],
  ["trt-77", "Pleural Effusion Tapping & Chest Tube (ICD)", "Pulmonology", 16000, 3, true, 0.72, "PL-03", "MP-ICD-01", false, "Maps to intercostal tube drainage for pleural effusion or pneumothorax.", "procedure"],
  ["trt-78", "Diagnostic Bronchoscopy + BAL Wash", "Pulmonology", 14500, 1, true, 0.72, "PL-04", "MP-BRO-01", false, "Maps to flexible fibreoptic bronchoscopy and alveolar lavage sampling.", "procedure"],
  ["trt-79", "Pulmonary Function Test (PFT) + Chest X-Ray", "Pulmonology", 1800, 0, false, 0, "OPD-PUL", "PL-PFT-01", false, "Illustrative reference price — outpatient spirometry and digital chest radiograph bundle.", "diagnostic"],
  ["trt-80", "ARDS / Ventilator ICU Stabilization (5 Days)", "Pulmonology", 72000, 5, true, 0.72, "PL-05", "MC-VEN-01", false, "Maps to critical care invasive mechanical ventilation per-day ICU package.", "inpatient"],

  // Pediatrics (5)
  ["trt-81", "Pediatric Severe Dehydration / Gastroenteritis IPD (3 Days)", "Pediatrics", 11500, 3, true, 0.66, "PD-02", "PE-GE-01", true, "Maps to pediatric acute watery diarrhoea & IV rehydration package.", "inpatient"],
  ["trt-82", "Pediatric Pneumonia Ward / Oxygen Care (4 Days)", "Pediatrics", 16500, 4, true, 0.67, "PD-03", "PE-PNE-01", true, "Maps to pediatric lower respiratory infection inpatient management.", "inpatient"],
  ["trt-83", "Neonatal Phototherapy (Newborn Jaundice 2 Days)", "Pediatrics", 7500, 2, true, 0.68, "PD-04", "PE-JAU-01", true, "Maps to newborn hyperbilirubinemia intensive phototherapy package.", "inpatient"],
  ["trt-84", "Pediatric Febrile Seizure Observation (2 Days)", "Pediatrics", 10500, 2, true, 0.66, "PD-05", "PE-FSE-01", false, "Maps to acute febrile convulsion inpatient stabilization.", "inpatient"],
  ["trt-85", "Childhood Vaccination & Growth Checkup (OPD)", "Pediatrics", 1200, 0, false, 0, "OPD-PED", "PE-OPD-01", false, "Illustrative reference price — outpatient pediatric developmental assessment & consultation.", "consultation"],

  // ENT (4)
  ["trt-86", "Septoplasty (Deviated Nasal Septum)", "ENT", 28000, 2, true, 0.74, "EN-02", "SL-SEP-01", true, "Maps to submucosal resection / septoplasty ENT surgical package.", "procedure"],
  ["trt-87", "FESS Sinus Surgery (Endoscopic Sinusitis)", "ENT", 38000, 2, true, 0.74, "EN-03", "SL-FES-01", true, "Maps to functional endoscopic sinus surgery for chronic sinusitis.", "procedure"],
  ["trt-88", "Tympanoplasty (Eardrum Perforation Repair)", "ENT", 29000, 2, true, 0.74, "EN-04", "SL-TYM-01", true, "Maps to microsurgical tympanoplasty ear reconstruction.", "procedure"],
  ["trt-89", "Foreign Body Removal (Ear/Nose/Throat Endoscopic)", "ENT", 7500, 0, true, 0.70, "EN-05", "SL-FBR-01", false, "Maps to endoscopic ENT foreign body extraction.", "procedure"],

  // Dental (3)
  ["trt-90", "Impacted Wisdom Tooth Surgical Extraction", "Dental", 4800, 0, false, 0, "DN-02", "DN-EXT-01", false, "Illustrative reference price — outpatient surgical third-molar disimpaction.", "procedure"],
  ["trt-91", "Full Scaling, Polishing & Periodontal Care", "Dental", 1800, 0, false, 0, "DN-03", "DN-SCL-01", false, "Illustrative reference price — outpatient dental scaling and gum hygiene package.", "procedure"],
  ["trt-92", "Jaw Fracture Wiring / Mandible Fixation", "Dental", 26000, 3, true, 0.74, "DN-04", "OM-JAW-01", false, "Maps to oral & maxillofacial mandible fracture open/closed fixation.", "procedure"],

  // General Medicine (4)
  ["trt-93", "Typhoid / Enteric Fever Inpatient Care (4 Days)", "General Medicine", 13500, 4, true, 0.65, "GM-02", "MG-TYP-01", true, "Maps to complicated enteric fever inpatient antibiotic & supportive care.", "inpatient"],
  ["trt-94", "Severe Malaria / Complicated Fever Ward (4 Days)", "General Medicine", 15500, 4, true, 0.66, "GM-03", "MG-MAL-01", true, "Maps to complicated malaria inpatient management.", "inpatient"],
  ["trt-95", "Acute Jaundice / Viral Hepatitis Inpatient Support", "General Medicine", 17000, 4, true, 0.66, "GM-04", "MG-HEP-01", true, "Maps to acute hepatic insufficiency supportive ward care.", "inpatient"],
  ["trt-96", "Diabetic Ketoacidosis / Severe Hyperglycemia ICU (3 Days)", "General Medicine", 31000, 3, true, 0.68, "GM-05", "MG-DKA-01", true, "Maps to acute endocrine emergency ICU insulin & electrolyte care.", "inpatient"],

  // Radiology & Diagnostics (4)
  ["trt-97", "Ultrasound Abdomen & Pelvis + Doppler", "Radiology & Diagnostics", 1600, 0, false, 0, "RAD-USG", "RD-USG-01", true, "Illustrative reference price — outpatient high-resolution abdominal sonography.", "diagnostic"],
  ["trt-98", "Digital X-Ray + Complete Blood Count & Metabolic Panel", "Radiology & Diagnostics", 1400, 0, false, 0, "RAD-XR", "RD-LAB-01", true, "Illustrative reference price — basic outpatient X-ray + CBC, sugar, kidney & liver panel.", "diagnostic"],
  ["trt-99", "2D Echocardiography + TMT Stress Test", "Radiology & Diagnostics", 3200, 0, false, 0, "RAD-ECO", "RD-ECO-01", true, "Illustrative reference price — outpatient cardiac ultrasound and treadmill stress bundle.", "diagnostic"],
  ["trt-100", "Upper GI Endoscopy (Diagnostic OGD)", "Radiology & Diagnostics", 4500, 0, true, 0.65, "RAD-END", "GS-END-01", true, "Maps to diagnostic upper gastrointestinal endoscopy for chronic GERD/bleed.", "diagnostic"],
];

// Addendum (+40 non-duplicate services across expanded specialties & diagnostics)
const EXTRA_40_ADDENDUM: ExtraTuple[] = [
  // Mental Health (sensitive=true)
  ["trt-101", "Psychiatric Consultation (First Visit)", "Psychiatry", 800, 0, false, 0, "MH-OPD", "MH-PSY-01", false, "Illustrative reference price — initial 30-45 min confidential mental health evaluation.", "consultation", true],
  ["trt-102", "Psychiatric Follow-Up Consultation", "Psychiatry", 500, 0, false, 0, "MH-FUP", "MH-PSY-02", false, "Illustrative reference price — follow-up psychiatric support & care plan review.", "consultation", true],
  ["trt-103", "Inpatient Psychiatric Stabilization Care (Per Day)", "Psychiatry", 2800, 1, true, 0.68, "MH-01", "MH-IPD-01", true, "Maps to PM-JAY inpatient mental health ward care package (per day).", "inpatient", true],
  ["trt-104", "De-Addiction & Rehabilitation Programme (Per Month)", "Psychiatry", 18000, 15, false, 0, "MH-REH", "MH-DAD-01", false, "Illustrative reference price — structured inpatient/daycare de-addiction & recovery support.", "course", true],
  ["trt-105", "Counselling / Psychotherapy Course (8 Sessions)", "Clinical Psychology/Counselling", 6400, 0, false, 0, "MH-COU", "MH-CBT-01", false, "Illustrative reference price — structured 8-session confidential therapy & counselling course.", "course", true],
  ["trt-106", "Psychological Assessment & Psychometric Evaluation", "Clinical Psychology/Counselling", 2200, 0, false, 0, "MH-ASS", "MH-ASM-01", false, "Illustrative reference price — standardized cognitive, developmental & attention screening.", "diagnostic", true],

  // ENT
  ["trt-107", "Hearing Evaluation & Pure-Tone Audiometry (PTA)", "ENT", 900, 0, false, 0, "EN-AUD", "SL-AUD-01", false, "Illustrative reference price — diagnostic audiology & hearing threshold evaluation.", "diagnostic", false],

  // Dermatology
  ["trt-108", "Dermatology Consultation + Minor Skin Procedure", "Dermatology", 1800, 0, false, 0, "DR-01", "DR-SKN-01", false, "Illustrative reference price — skin specialist OPD visit + biopsy/cryo/excision.", "procedure", false],
  ["trt-109", "Skin Patch & Allergy Sensitivity Test", "Dermatology", 2400, 0, false, 0, "DR-ALL", "DR-PAT-01", false, "Illustrative reference price — allergen patch testing for recurrent skin/contact allergy.", "diagnostic", false],

  // Ophthalmology additions
  ["trt-110", "Glaucoma Evaluation & Medical/Laser Management", "Ophthalmology", 2100, 0, false, 0, "EY-GLC", "OP-GLC-01", false, "Illustrative reference price — tonometry, perimetry visual field & OCT optic nerve check.", "diagnostic", false],
  ["trt-111", "Spectacle Refraction & Comprehensive Eye Check", "Ophthalmology", 450, 0, false, 0, "EY-OPT", "OP-REF-01", false, "Illustrative reference price — vision acuity test and eyeglass power prescription.", "consultation", false],

  // Dental addition
  ["trt-112", "Simple Tooth Extraction (Non-Surgical)", "Dental", 1200, 0, false, 0, "DN-05", "DN-SMP-01", false, "Illustrative reference price — routine outpatient dental extraction under local numbing.", "procedure", false],

  // Pediatrics & Neonatology (NICU)
  ["trt-113", "Pediatric Specialist OPD Consultation", "Pediatrics", 550, 0, false, 0, "PD-OPD", "PE-CON-01", false, "Illustrative reference price — child health OPD assessment with growth monitoring.", "consultation", false],
  ["trt-114", "Neonatology NICU Intensive Care (Per Day)", "Neonatology (NICU)", 9500, 1, true, 0.68, "NC-01", "NC-DAY-01", true, "Maps to level-III neonatal intensive care unit (NICU) daily stabilization package.", "inpatient", false],

  // Obstetrics & Gynecology addition
  ["trt-115", "Pregnancy Anomaly & Growth Ultrasound (Level-2 USG)", "Gynecology & Obstetrics", 2200, 0, false, 0, "OB-USG", "OG-USG-01", false, "Illustrative reference price — obstetric fetal ultrasound and antenatal Doppler check.", "diagnostic", false],

  // Urology & Nephrology workup
  ["trt-116", "Urine Culture & Renal/Bladder Urology Work-up", "Urology", 1600, 0, false, 0, "UR-WKP", "SU-WKP-01", false, "Illustrative reference price — urology consult, urine culture and KUB ultrasound work-up.", "diagnostic", false],
  ["trt-117", "Nephrology Specialist CKD & Dialysis Review", "Nephrology", 900, 0, false, 0, "NP-OPD", "MN-OPD-01", false, "Illustrative reference price — specialist kidney care evaluation & lab trend review.", "consultation", false],

  // Neurology workup
  ["trt-118", "Epilepsy & Seizure Specialist Work-up", "Neurology", 4800, 0, false, 0, "NR-WKP", "NR-SEP-01", false, "Illustrative reference price — neurology consult, EEG review & epilepsy monitoring panel.", "diagnostic", false],

  // Pulmonology workup
  ["trt-119", "Sleep Apnea & Chronic Respiratory Assessment", "Pulmonology", 3500, 0, false, 0, "PL-SLP", "PL-SLP-01", false, "Illustrative reference price — pulmonology consult, overnight oximetry & spirometry.", "diagnostic", false],

  // Gastroenterology
  ["trt-120", "Diagnostic Colonoscopy + Biopsy", "Gastroenterology", 6800, 0, true, 0.66, "GE-01", "GE-COL-01", true, "Maps to lower GI colonoscopy endoscopic screening and mucosal biopsy.", "procedure", false],
  ["trt-121", "Gastroenterology & Liver Specialist Work-up", "Gastroenterology", 900, 0, false, 0, "GE-OPD", "GE-CON-01", false, "Illustrative reference price — GI specialist consultation for chronic acidity, liver or bowel issues.", "consultation", false],

  // Endocrinology
  ["trt-122", "Endocrinology Diabetes & Thyroid Management Work-up", "Endocrinology", 1100, 0, false, 0, "ED-OPD", "ED-CON-01", false, "Illustrative reference price — hormone & diabetes specialist evaluation.", "consultation", false],
  ["trt-123", "Metabolic, PCOS & Endocrine Hormone Panel", "Endocrinology", 2800, 0, false, 0, "ED-PNL", "ED-LAB-01", false, "Illustrative reference price — endocrinology hormone & insulin-resistance diagnostic work-up.", "diagnostic", false],

  // Oncology
  ["trt-124", "Chemotherapy Daycare Infusion Cycle", "Oncology", 16500, 0, true, 0.75, "ON-01", "MO-CHM-01", true, "Maps to PM-JAY medical oncology daycare chemotherapy administration cycle.", "procedure", false],
  ["trt-125", "External Beam Radiotherapy Course (Package)", "Oncology", 62000, 0, true, 0.76, "ON-02", "RO-EBR-01", true, "Maps to PM-JAY linear accelerator external beam radiotherapy full course.", "course", false],
  ["trt-126", "Preventive Cancer Screening Package (Oral / Breast / Cervical)", "Oncology", 3200, 0, false, 0, "ON-SCR", "ON-SCR-01", false, "Illustrative reference price — early awareness screening & cytology/imaging check.", "diagnostic", false],

  // Physiotherapy (Orthopedics & Physiotherapy)
  ["trt-127", "Post-Fracture / Arthritis Physiotherapy Course (10 Sessions)", "Physiotherapy", 4500, 0, false, 0, "PT-CRS", "PT-REH-01", false, "Illustrative reference price — supervised 10-session mobility, gait & pain rehabilitation.", "course", false],

  // Plastic & Burns
  ["trt-128", "Acute Burns Dressing & Ward Care (4 Days)", "Plastic & Burns", 26000, 4, true, 0.70, "PB-01", "SB-BRN-01", true, "Maps to PM-JAY acute burn wound dressing, fluid resuscitation & ward stabilization.", "inpatient", false],
  ["trt-129", "Burn Contracture Release / Skin Graft Surgery", "Plastic & Burns", 42000, 4, true, 0.74, "PB-02", "SB-GRF-01", false, "Maps to reconstructive split-skin grafting / post-burn contracture release.", "procedure", false],

  // Emergency/Trauma
  ["trt-130", "Emergency & Trauma First-Hour Stabilization (ER Bay)", "Emergency/Trauma", 5500, 1, true, 0.65, "EM-01", "EM-STB-01", true, "Maps to emergency casualty triage, IV resuscitation & urgent monitoring.", "inpatient", false],
  ["trt-131", "Road Traffic Polytrauma Stabilization (3 Days)", "Emergency/Trauma", 48000, 3, true, 0.72, "EM-02", "EM-TRM-01", true, "Maps to acute multi-system trauma ICU/HDU inpatient stabilization package.", "inpatient", false],

  // Pathology (Lab Packages) & Standalone Cardiology / Radiology Diagnostics
  ["trt-132", "Complete Blood Count (CBC) Lab Test", "Pathology", 350, 0, false, 0, "PT-CBC", "PA-CBC-01", false, "Illustrative reference price — automated hemogram (Hb, WBC, Platelets, RBC).", "diagnostic", false],
  ["trt-133", "Blood Sugar (FBS/PPBS) & HbA1c Diabetes Panel", "Pathology", 750, 0, false, 0, "PT-SUG", "PA-SUG-01", false, "Illustrative reference price — fasting/post-meal glucose + 3-month HbA1c blood test.", "diagnostic", false],
  ["trt-134", "Lipid, Liver (LFT) & Kidney (KFT) Combined Panel", "Pathology", 1650, 0, false, 0, "PT-MET", "PA-MET-01", false, "Illustrative reference price — comprehensive preventive blood chemistry package.", "diagnostic", false],
  ["trt-135", "Thyroid Function Panel (TSH, T3, T4)", "Pathology", 650, 0, false, 0, "PT-THY", "PA-THY-01", false, "Illustrative reference price — standard morning serum thyroid hormone profile.", "diagnostic", false],
  ["trt-136", "12-Lead ECG (Electrocardiogram)", "Cardiology", 350, 0, false, 0, "CD-ECG", "CD-ECG-01", false, "Illustrative reference price — rapid cardiac rhythm and conduction tracing.", "diagnostic", false],
  ["trt-137", "2D Echocardiography (Standalone Cardiac Echo)", "Cardiology", 1900, 0, false, 0, "CD-ECH", "CD-ECH-01", false, "Illustrative reference price — outpatient Doppler heart ultrasound.", "diagnostic", false],
  ["trt-138", "Digital X-Ray (Single Region Chest / Limb)", "Radiology & Diagnostics", 550, 0, false, 0, "RD-XRY", "RD-XRY-01", false, "Illustrative reference price — standard single-view digital radiograph.", "diagnostic", false],
  ["trt-139", "Diagnostic Ultrasound (Whole Abdomen Standalone)", "Radiology & Diagnostics", 1100, 0, false, 0, "RD-ABD", "RD-ABD-01", false, "Illustrative reference price — outpatient abdominal & pelvic sonography.", "diagnostic", false],
  ["trt-140", "CT Brain / Head Scan (Plain)", "Radiology & Diagnostics", 2800, 0, false, 0, "RD-CTB", "RD-CTB-01", false, "Illustrative reference price — rapid neuroimaging CT head scan.", "diagnostic", false],
];

function defaultBreakdown(
  pmjay: boolean,
  specialty: string,
  category: TreatmentCategory,
  sensitive: boolean
): TreatmentSeedItem["breakdown"] {
  if (sensitive && !pmjay) {
    // Non-pharmacological or outpatient supportive mental health breakdown (no medicine pushing)
    if (category === "course") {
      return { consultation: 20, diagnostics: 10, procedure: 60, medicines: 0, followUp: 10 };
    }
    if (category === "diagnostic") {
      return { consultation: 25, diagnostics: 65, procedure: 0, medicines: 0, followUp: 10 };
    }
    return { consultation: 70, diagnostics: 10, procedure: 0, medicines: 0, followUp: 20 };
  }
  if (category === "diagnostic" || specialty === "Radiology & Diagnostics" || specialty === "Pathology") {
    return { consultation: 8, diagnostics: 82, procedure: 0, medicines: 4, followUp: 6 };
  }
  if (category === "consultation") {
    return { consultation: 68, diagnostics: 14, procedure: 0, medicines: 10, followUp: 8 };
  }
  if (category === "course" && specialty === "Physiotherapy") {
    return { consultation: 15, diagnostics: 5, procedure: 68, medicines: 4, followUp: 8 };
  }
  if (!pmjay) {
    return { consultation: 30, diagnostics: 28, procedure: 22, medicines: 12, followUp: 8 };
  }
  return { consultation: 9, diagnostics: 14, procedure: 57, medicines: 14, followUp: 6 };
}

export function build100Treatments(): TreatmentSeedItem[] {
  // Filter core 20 by explicit ID set so syncing /data/treatments.json with 140 rows stays idempotent
  const core20 = (core20Raw as Array<{
    id: string;
    name: string;
    specialty: string;
    basePrice: number;
    breakdown: TreatmentSeedItem["breakdown"];
    typicalStayDays: number;
    pmjayCovered?: boolean;
    coveredShare?: number;
  }>)
    .filter((t) => CORE_20_IDS.has(t.id))
    .map((t) => {
      const meta = CORE_META[t.id] ?? {
        pkg: "GEN-00",
        code: `${t.id.toUpperCase()}`,
        just: "Core seeded procedure benchmark.",
        term: t.name,
        category: "procedure" as TreatmentCategory,
      };
      return {
        id: t.id,
        name: t.name,
        specialty: t.specialty,
        category: meta.category,
        sensitive: false,
        basePrice: t.basePrice,
        breakdown: t.breakdown,
        typicalStayDays: t.typicalStayDays,
        pmjayCovered: Boolean(t.pmjayCovered),
        coveredShare: t.coveredShare ?? 0,
        provenance: Boolean(t.pmjayCovered) ? ("official" as const) : ("modeled" as const),
        isCore20: true,
        priorityHbp: true,
        suggestedSearchTerm: meta.term,
        hbpPackageCode: meta.pkg,
        hbpProcedureCode: meta.code,
        hbpJustification: meta.just,
      };
    });

  const combinedExtras = [...EXTRA_80, ...EXTRA_40_ADDENDUM].map(
    ([
      id,
      name,
      specialty,
      basePrice,
      typicalStayDays,
      pmjayCovered,
      coveredShare,
      hbpPackageCode,
      hbpProcedureCode,
      priorityHbp,
      hbpJustification,
      catOverride,
      sensitiveFlag,
    ]) => {
      const category: TreatmentCategory =
        catOverride ??
        (typicalStayDays > 0 && !pmjayCovered ? "inpatient" : "procedure");
      const sensitive = Boolean(sensitiveFlag);
      return {
        id,
        name,
        specialty,
        category,
        sensitive,
        basePrice,
        breakdown: defaultBreakdown(pmjayCovered, specialty, category, sensitive),
        typicalStayDays,
        pmjayCovered,
        coveredShare,
        provenance: pmjayCovered ? ("official" as const) : ("modeled" as const),
        isCore20: false,
        priorityHbp,
        suggestedSearchTerm: name.replace(/\s*\([^)]*\)/g, "").trim(),
        hbpPackageCode,
        hbpProcedureCode,
        hbpJustification,
      };
    }
  );

  return [...core20, ...combinedExtras];
}

export const buildExtendedTreatments = build100Treatments;
