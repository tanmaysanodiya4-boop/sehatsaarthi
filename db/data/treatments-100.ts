import core20Raw from "../../data/treatments.json";

export interface TreatmentSeedItem {
  id: string;
  name: string;
  specialty: string;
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
  isCore20: boolean;
  priorityHbp: boolean;
  suggestedSearchTerm: string;
  hbpPackageCode: string;
  hbpProcedureCode: string;
  hbpJustification: string;
}

const CORE_META: Record<
  string,
  { pkg: string; code: string; just: string; term: string }
> = {
  "trt-01": { pkg: "OPD-GM", code: "GM-OPD-01", just: "Outpatient physician consultation (not an inpatient PM-JAY package).", term: "General medicine OPD consultation" },
  "trt-02": { pkg: "RAD-MRI", code: "RD-MRI-01", just: "Standalone outpatient MRI neuroimaging unless bundled in IPD admission.", term: "MRI brain spine scan" },
  "trt-03": { pkg: "RAD-CT", code: "RD-CT-01", just: "Diagnostic chest/abdomen CT scan benchmarked against public radiology schedule.", term: "CT scan thorax abdomen" },
  "trt-04": { pkg: "SG-01", code: "GS-APP-01", just: "Maps to PM-JAY laparoscopic appendectomy surgical package.", term: "Appendicectomy laparoscopic" },
  "trt-05": { pkg: "OB-01", code: "OG-DEL-01", just: "Maps to institutional normal vaginal delivery inpatient package.", term: "Normal delivery obstetric" },
  "trt-06": { pkg: "OB-02", code: "OG-LSC-01", just: "Maps to lower-segment caesarean section (LSCS) maternal package.", term: "Caesarean section LSCS" },
  "trt-07": { pkg: "OR-01", code: "OR-TKR-01", just: "Maps to unilateral total knee replacement arthroplasty with implant cap.", term: "Total knee replacement arthroplasty" },
  "trt-08": { pkg: "EY-01", code: "OP-CAT-01", just: "Maps to phacoemulsification cataract extraction with foldable IOL.", term: "Cataract phacoemulsification IOL" },
  "trt-09": { pkg: "CD-01", code: "MC-PTC-01", just: "Maps to coronary angioplasty PTCA with drug-eluting stent.", term: "PTCA coronary angioplasty stent" },
  "trt-10": { pkg: "NP-01", code: "MN-DIA-01", just: "Maps to per-session maintenance hemodialysis under PM-JAY nephrology.", term: "Hemodialysis peritoneal dialysis" },
  "trt-11": { pkg: "OR-02", code: "OR-ORF-01", just: "Maps to open reduction internal fixation (ORIF) long-bone plating.", term: "Open reduction internal fixation fracture" },
  "trt-12": { pkg: "SG-02", code: "GS-CHO-01", just: "Maps to laparoscopic cholecystectomy for symptomatic gallstones.", term: "Laparoscopic cholecystectomy gallbladder" },
  "trt-13": { pkg: "SG-03", code: "GS-HER-01", just: "Maps to open/laparoscopic hernioplasty with polypropylene mesh.", term: "Inguinal hernia mesh hernioplasty" },
  "trt-14": { pkg: "UR-01", code: "SU-URS-01", just: "Maps to ureteroscopic lithotripsy (URSL) stone fragmentation package.", term: "URSL ureteroscopic kidney stone" },
  "trt-15": { pkg: "GM-01", code: "MG-FEV-01", just: "Maps to acute febrile illness / severe dengue inpatient ward care.", term: "Acute febrile illness dengue ward" },
  "trt-16": { pkg: "EN-01", code: "SL-TON-01", just: "Maps to bilateral tonsillectomy ENT inpatient procedure package.", term: "Tonsillectomy adenoidectomy ENT" },
  "trt-17": { pkg: "DN-01", code: "DN-RCT-01", just: "Standard adult endodontic root canal therapy and crown benchmark.", term: "Root canal dental extraction" },
  "trt-18": { pkg: "PD-01", code: "MP-NIC-01", just: "Maps to per-day neonatal ICU stabilization multiplied by 3-day stay.", term: "NICU neonatal intensive care" },
  "trt-19": { pkg: "NR-01", code: "MN-STR-01", just: "Maps to acute ischemic stroke thrombolysis/stabilization ICU package.", term: "Acute cerebrovascular accident stroke" },
  "trt-20": { pkg: "CD-DIAG", code: "CD-WKP-01", just: "Outpatient ECHO/ECG/PFT workup benchmark (standalone diagnostic).", term: "Echocardiography ECG treadmill PFT" },
};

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
  just: string
];

const EXTRA_80: ExtraTuple[] = [
  // Cardiology (7)
  ["trt-21", "Coronary Angiography (CAG Diagnostic)", "Cardiology", 14500, 1, true, 0.76, "CD-02", "MC-CAG-01", true, "Maps to diagnostic selective coronary angiography daycare/short-stay package."],
  ["trt-22", "Single-Chamber Permanent Pacemaker Implant", "Cardiology", 88000, 3, true, 0.78, "CD-03", "MC-PAC-01", true, "Maps to permanent pacemaker implantation with pulse generator device."],
  ["trt-23", "Dual-Chamber Permanent Pacemaker Implant", "Cardiology", 128000, 4, true, 0.78, "CD-04", "MC-PAC-02", false, "Maps to dual-chamber DDD pacemaker cardiac rhythm device package."],
  ["trt-24", "Coronary Artery Bypass Grafting (CABG)", "Cardiology", 165000, 8, true, 0.80, "CD-05", "SV-CAB-01", true, "Maps to open coronary artery bypass graft surgery CTVS package."],
  ["trt-25", "Heart Valve Replacement (Single Valve)", "Cardiology", 158000, 8, true, 0.79, "CD-06", "SV-VLV-01", false, "Maps to prosthetic mitral or aortic single-valve replacement surgery."],
  ["trt-26", "Acute Heart Failure / Pulmonary Edema ICU (4 Days)", "Cardiology", 42000, 4, true, 0.70, "CD-07", "MC-ICU-01", false, "Maps to acute decompensated cardiac ICU medical management package."],
  ["trt-27", "ASD / VSD Device Closure (Congenital Heart)", "Cardiology", 118000, 3, true, 0.76, "CD-08", "MC-ASD-01", false, "Maps to percutaneous atrial/ventricular septal defect device closure."],

  // General Surgery (10)
  ["trt-28", "Umbilical / Ventral Hernia Repair with Mesh", "General Surgery", 38000, 3, true, 0.75, "SG-04", "GS-VHR-01", true, "Maps to ventral or incisional hernia mesh repair surgical package."],
  ["trt-29", "Haemorrhoidectomy (Piles Surgery / Stapler)", "General Surgery", 26000, 2, true, 0.74, "SG-05", "GS-HEM-01", true, "Maps to surgical haemorrhoidectomy anorectal procedure package."],
  ["trt-30", "Fistulectomy / Anal Fissure Surgery", "General Surgery", 22000, 2, true, 0.73, "SG-06", "GS-FIS-01", false, "Maps to surgical excision of perianal fistula tract."],
  ["trt-31", "Hydrocele Repair (Eversion of Sac)", "General Surgery", 16500, 1, true, 0.74, "SG-07", "GS-HYD-01", true, "Maps to unilateral scrotal hydrocele surgery."],
  ["trt-32", "Thyroidectomy (Hemi / Subtotal)", "General Surgery", 46000, 4, true, 0.75, "SG-08", "GS-THY-01", true, "Maps to open partial/total thyroid gland excision package."],
  ["trt-33", "Breast Lump Excision (Fibroadenoma Biopsy)", "General Surgery", 18000, 1, true, 0.72, "SG-09", "GS-BRS-01", true, "Maps to surgical excision of benign breast lesion with histopathology."],
  ["trt-34", "Perforated Ulcer / Exploratory Laparotomy", "General Surgery", 58000, 6, true, 0.76, "SG-10", "GS-LAP-01", false, "Maps to emergency exploratory laparotomy and perforation closure."],
  ["trt-35", "Varicose Veins Endovenous / Stripping", "General Surgery", 36000, 2, true, 0.73, "SG-11", "GS-VAR-01", false, "Maps to saphenofemoral ligation / endovenous thermal ablation."],
  ["trt-36", "Diabetic Foot Debridement & Wound Care", "General Surgery", 24000, 4, true, 0.70, "SG-12", "GS-DBF-01", true, "Maps to surgical debridement and necrotic tissue management."],
  ["trt-37", "Mastectomy (Modified Radical Breast Surgery)", "General Surgery", 54000, 5, true, 0.76, "SG-13", "SO-MAS-01", false, "Maps to surgical oncology breast tumour resection with nodal dissection."],

  // Orthopedics (8)
  ["trt-38", "Total Hip Replacement (THR Unilateral)", "Orthopedics", 132000, 6, true, 0.77, "OR-03", "OR-THR-01", true, "Maps to cemented/uncemented unilateral total hip arthroplasty."],
  ["trt-39", "ACL Ligament Reconstruction (Arthroscopic)", "Orthopedics", 64000, 3, true, 0.75, "OR-04", "OR-ACL-01", true, "Maps to arthroscopic anterior cruciate ligament graft reconstruction."],
  ["trt-40", "Lumbar Discectomy / Spine Decompression", "Orthopedics", 74000, 5, true, 0.76, "OR-05", "OR-DSC-01", true, "Maps to lumbar laminectomy and nerve root decompression package."],
  ["trt-41", "Femur / Hip Interlocking Nail Fixation", "Orthopedics", 48000, 5, true, 0.75, "OR-06", "OR-FMN-01", false, "Maps to closed reduction intramedullary nail fixation of femur shaft."],
  ["trt-42", "Implant Removal Surgery (Orthopedic Plate/Nail)", "Orthopedics", 19000, 1, true, 0.74, "OR-07", "OR-IMR-01", false, "Maps to scheduled orthopedic hardware extraction post-union."],
  ["trt-43", "Closed Reduction & POP Cast (Forearm/Ankle)", "Orthopedics", 8500, 0, true, 0.68, "OR-08", "OR-POP-01", true, "Maps to day-care fracture manipulation under anaesthesia and cast."],
  ["trt-44", "Knee Arthroscopy (Diagnostic / Meniscectomy)", "Orthopedics", 36000, 2, true, 0.74, "OR-09", "OR-ART-01", false, "Maps to arthroscopic partial meniscectomy or loose body removal."],
  ["trt-45", "Shoulder Rotator Cuff / Dislocation Repair", "Orthopedics", 58000, 3, true, 0.74, "OR-10", "OR-SHD-01", false, "Maps to Bankart / rotator cuff surgical stabilization."],

  // Gynecology & Obstetrics (8)
  ["trt-46", "Total Abdominal / Laparoscopic Hysterectomy", "Gynecology & Obstetrics", 48000, 4, true, 0.76, "OB-03", "OG-HYS-01", true, "Maps to benign uterus hysterectomy surgical package."],
  ["trt-47", "Dilation & Curettage (D&C Diagnostic/Incomplete)", "Gynecology & Obstetrics", 12500, 1, true, 0.72, "OB-04", "OG-DAC-01", true, "Maps to uterine cavity evacuation / endometrial diagnostic curettage."],
  ["trt-48", "Ovarian Cystectomy (Laparoscopic)", "Gynecology & Obstetrics", 42000, 3, true, 0.75, "OB-05", "OG-OVC-01", true, "Maps to laparoscopic ovarian cyst excision preserving ovarian tissue."],
  ["trt-49", "Ectopic Pregnancy Emergency Surgery", "Gynecology & Obstetrics", 44000, 4, true, 0.76, "OB-06", "OG-ECT-01", false, "Maps to ruptured/unruptured ectopic gestation salpingectomy package."],
  ["trt-50", "Fibroid Removal (Myomectomy)", "Gynecology & Obstetrics", 52000, 4, true, 0.75, "OB-07", "OG-MYO-01", false, "Maps to uterine fibroid enucleation surgery."],
  ["trt-51", "Pregnancy Antenatal Package (Visits + USG + Labs)", "Gynecology & Obstetrics", 9500, 0, false, 0, "OPD-ANC", "OG-ANC-01", false, "Outpatient antenatal checkup & ultrasound bundle benchmark."],
  ["trt-52", "High-Risk Pregnancy / Preeclampsia Stabilization", "Gynecology & Obstetrics", 26000, 3, true, 0.70, "OB-08", "OG-HRP-01", false, "Maps to inpatient antenatal hypertension stabilization care."],
  ["trt-53", "Tubectomy / Laparoscopic Sterilization", "Gynecology & Obstetrics", 11000, 1, true, 0.74, "OB-09", "OG-TUB-01", false, "Maps to female interval laparoscopic sterilization procedure."],

  // Ophthalmology (6)
  ["trt-54", "SICS Cataract Surgery (Small Incision + IOL)", "Ophthalmology", 11000, 0, true, 0.76, "EY-02", "OP-SIC-01", true, "Maps to manual small-incision cataract surgery under PM-JAY eye care."],
  ["trt-55", "Glaucoma Trabeculectomy Surgery", "Ophthalmology", 21000, 1, true, 0.74, "EY-03", "OP-TRB-01", true, "Maps to filtration trabeculectomy to lower intraocular pressure."],
  ["trt-56", "Retinal Laser Photocoagulation (Diabetic Retinopathy)", "Ophthalmology", 9500, 0, true, 0.72, "EY-04", "OP-PRP-01", false, "Maps to pan-retinal photocoagulation laser session."],
  ["trt-57", "Vitrectomy (Retinal Detachment / Haemorrhage)", "Ophthalmology", 54000, 2, true, 0.76, "EY-05", "OP-VIT-01", false, "Maps to pars plana vitrectomy with silicone oil or gas tamponade."],
  ["trt-58", "Pterygium Excision with Conjunctival Graft", "Ophthalmology", 11500, 0, true, 0.73, "EY-06", "OP-PTE-01", false, "Maps to ocular surface pterygium excision + autograft."],
  ["trt-59", "Squint (Strabismus) Correction Surgery", "Ophthalmology", 22000, 1, true, 0.73, "EY-07", "OP-SQT-01", false, "Maps to extraocular muscle alignment surgery."],

  // Urology & Nephrology (9)
  ["trt-60", "PCNL Kidney Stone Surgery (Large/Staghorn)", "Urology", 49000, 3, true, 0.76, "UR-02", "SU-PCN-01", true, "Maps to percutaneous nephrolithotomy tract kidney stone extraction."],
  ["trt-61", "TURP Prostate Surgery (Benign Enlargement)", "Urology", 45000, 3, true, 0.76, "UR-03", "SU-TRP-01", true, "Maps to transurethral resection of prostate endoscopic package."],
  ["trt-62", "DJ Stent Placement / Removal (Cystoscopic)", "Urology", 14000, 1, true, 0.74, "UR-04", "SU-DJS-01", true, "Maps to cystoscopic double-J ureteral stent insertion or removal."],
  ["trt-63", "ESWL Shockwave Lithotripsy (Non-Invasive Stone)", "Urology", 22000, 0, true, 0.74, "UR-05", "SU-ESW-01", false, "Maps to extracorporeal shockwave renal stone fragmentation session."],
  ["trt-64", "Circumcision / Phimosis Surgery", "Urology", 13000, 0, true, 0.72, "UR-06", "SU-CIR-01", false, "Maps to surgical circumcision daycare procedure."],
  ["trt-65", "AV Fistula Creation (For Dialysis Access)", "Nephrology", 19500, 1, true, 0.74, "NP-02", "SU-AVF-01", true, "Maps to radiocephalic or brachiocephalic arteriovenous fistula creation."],
  ["trt-66", "Permacath / Tunnelled Dialysis Catheter Insertion", "Nephrology", 18000, 1, true, 0.73, "NP-03", "MN-PRM-01", false, "Maps to fluoroscopy-guided tunnelled central venous dialysis catheter."],
  ["trt-67", "Acute Kidney Injury (AKI) Ward Stabilization (4 Days)", "Nephrology", 28000, 4, true, 0.68, "NP-04", "MN-AKI-01", false, "Maps to acute renal failure inpatient fluid & metabolic care."],
  ["trt-68", "Urethral Stricture Optical Internal Urethrotomy", "Urology", 25000, 2, true, 0.74, "UR-07", "SU-OIU-01", false, "Maps to endoscopic visual internal urethrotomy (OIU)."],

  // Neurology & Brain (6)
  ["trt-69", "EEG & Nerve Conduction Study (NCS) Workup", "Neurology", 4200, 0, false, 0, "OPD-NEU", "NR-EEG-01", false, "Outpatient neuro-electrophysiology test for seizures & neuropathy."],
  ["trt-70", "Status Epilepticus / Severe Seizure ICU (3 Days)", "Neurology", 36000, 3, true, 0.68, "NR-02", "MN-EPI-01", true, "Maps to refractory seizure emergency ICU management."],
  ["trt-71", "Head Trauma / Subdural Haematoma Craniotomy", "Neurology", 98000, 7, true, 0.77, "NR-03", "SN-CRN-01", true, "Maps to emergency neurosurgical burr-hole/craniotomy evacuation."],
  ["trt-72", "VP Shunt Placement (Hydrocephalus)", "Neurology", 54000, 5, true, 0.75, "NR-04", "SN-VPS-01", false, "Maps to ventriculoperitoneal CSF shunt surgical implantation."],
  ["trt-73", "Guillain-Barré Syndrome (GBS) Neurology Ward Care", "Neurology", 64000, 7, true, 0.68, "NR-05", "MN-GBS-01", false, "Maps to acute inflammatory neuropathy inpatient monitoring care."],
  ["trt-74", "Chronic Migraine & Vertigo Specialist Workup", "Neurology", 2800, 0, false, 0, "OPD-MIG", "NR-MIG-01", false, "Outpatient neurology consultation plus visual/balance screening."],

  // Pulmonology & TB / Chest (6)
  ["trt-75", "Severe Pneumonia / COPD Exacerbation Ward (5 Days)", "Pulmonology", 24000, 5, true, 0.68, "PL-01", "MP-PNE-01", true, "Maps to community-acquired pneumonia / acute COPD exacerbation IPD care."],
  ["trt-76", "Acute Asthma / Respiratory Distress HDU (3 Days)", "Pulmonology", 19000, 3, true, 0.67, "PL-02", "MP-AST-01", true, "Maps to acute severe asthma inpatient oxygen & nebulization stabilization."],
  ["trt-77", "Pleural Effusion Tapping & Chest Tube (ICD)", "Pulmonology", 16000, 3, true, 0.72, "PL-03", "MP-ICD-01", false, "Maps to intercostal tube drainage for pleural effusion or pneumothorax."],
  ["trt-78", "Diagnostic Bronchoscopy + BAL Wash", "Pulmonology", 14500, 1, true, 0.72, "PL-04", "MP-BRO-01", false, "Maps to flexible fibreoptic bronchoscopy and alveolar lavage sampling."],
  ["trt-79", "Pulmonary Function Test (PFT) + Chest X-Ray", "Pulmonology", 1800, 0, false, 0, "OPD-PUL", "PL-PFT-01", false, "Outpatient spirometry and digital chest radiograph bundle."],
  ["trt-80", "ARDS / Ventilator ICU Stabilization (5 Days)", "Pulmonology", 72000, 5, true, 0.72, "PL-05", "MC-VEN-01", false, "Maps to critical care invasive mechanical ventilation per-day ICU package."],

  // Pediatrics (5)
  ["trt-81", "Pediatric Severe Dehydration / Gastroenteritis IPD (3 Days)", "Pediatrics", 11500, 3, true, 0.66, "PD-02", "PE-GE-01", true, "Maps to pediatric acute watery diarrhoea & IV rehydration package."],
  ["trt-82", "Pediatric Pneumonia Ward / Oxygen Care (4 Days)", "Pediatrics", 16500, 4, true, 0.67, "PD-03", "PE-PNE-01", true, "Maps to pediatric lower respiratory infection inpatient management."],
  ["trt-83", "Neonatal Phototherapy (Newborn Jaundice 2 Days)", "Pediatrics", 7500, 2, true, 0.68, "PD-04", "PE-JAU-01", true, "Maps to newborn hyperbilirubinemia intensive phototherapy package."],
  ["trt-84", "Pediatric Febrile Seizure Observation (2 Days)", "Pediatrics", 10500, 2, true, 0.66, "PD-05", "PE-FSE-01", false, "Maps to acute febrile convulsion inpatient stabilization."],
  ["trt-85", "Childhood Vaccination & Growth Checkup (OPD)", "Pediatrics", 1200, 0, false, 0, "OPD-PED", "PE-OPD-01", false, "Outpatient pediatric developmental assessment & consultation."],

  // ENT (4)
  ["trt-86", "Septoplasty (Deviated Nasal Septum)", "ENT", 28000, 2, true, 0.74, "EN-02", "SL-SEP-01", true, "Maps to submucosal resection / septoplasty ENT surgical package."],
  ["trt-87", "FESS Sinus Surgery (Endoscopic Sinusitis)", "ENT", 38000, 2, true, 0.74, "EN-03", "SL-FES-01", true, "Maps to functional endoscopic sinus surgery for chronic sinusitis."],
  ["trt-88", "Tympanoplasty (Eardrum Perforation Repair)", "ENT", 29000, 2, true, 0.74, "EN-04", "SL-TYM-01", true, "Maps to microsurgical tympanoplasty ear reconstruction."],
  ["trt-89", "Foreign Body Removal (Ear/Nose/Throat Endoscopic)", "ENT", 7500, 0, true, 0.70, "EN-05", "SL-FBR-01", false, "Maps to endoscopic ENT foreign body extraction."],

  // Dental (3)
  ["trt-90", "Impacted Wisdom Tooth Surgical Extraction", "Dental", 4800, 0, false, 0, "DN-02", "DN-EXT-01", false, "Outpatient surgical third-molar disimpaction benchmark."],
  ["trt-91", "Full Scaling, Polishing & Periodontal Care", "Dental", 1800, 0, false, 0, "DN-03", "DN-SCL-01", false, "Outpatient dental scaling and gum hygiene package."],
  ["trt-92", "Jaw Fracture Wiring / Mandible Fixation", "Dental", 26000, 3, true, 0.74, "DN-04", "OM-JAW-01", false, "Maps to oral & maxillofacial mandible fracture open/closed fixation."],

  // General Medicine (4)
  ["trt-93", "Typhoid / Enteric Fever Inpatient Care (4 Days)", "General Medicine", 13500, 4, true, 0.65, "GM-02", "MG-TYP-01", true, "Maps to complicated enteric fever inpatient antibiotic & supportive care."],
  ["trt-94", "Severe Malaria / Complicated Fever Ward (4 Days)", "General Medicine", 15500, 4, true, 0.66, "GM-03", "MG-MAL-01", true, "Maps to complicated malaria inpatient management."],
  ["trt-95", "Acute Jaundice / Viral Hepatitis Inpatient Support", "General Medicine", 17000, 4, true, 0.66, "GM-04", "MG-HEP-01", true, "Maps to acute hepatic insufficiency supportive ward care."],
  ["trt-96", "Diabetic Ketoacidosis / Severe Hyperglycemia ICU (3 Days)", "General Medicine", 31000, 3, true, 0.68, "GM-05", "MG-DKA-01", true, "Maps to acute endocrine emergency ICU insulin & electrolyte care."],

  // Radiology & Diagnostics (4)
  ["trt-97", "Ultrasound Abdomen & Pelvis + Doppler", "Radiology & Diagnostics", 1600, 0, false, 0, "RAD-USG", "RD-USG-01", true, "Outpatient high-resolution abdominal sonography benchmark."],
  ["trt-98", "Digital X-Ray + Complete Blood Count & Metabolic Panel", "Radiology & Diagnostics", 1400, 0, false, 0, "RAD-XR", "RD-LAB-01", true, "Basic outpatient X-ray + CBC, sugar, kidney & liver panel."],
  ["trt-99", "2D Echocardiography + TMT Stress Test", "Radiology & Diagnostics", 3200, 0, false, 0, "RAD-ECO", "RD-ECO-01", true, "Outpatient cardiac ultrasound and treadmill stress diagnostic bundle."],
  ["trt-100", "Upper GI Endoscopy (Diagnostic OGD)", "Radiology & Diagnostics", 4500, 0, true, 0.65, "RAD-END", "GS-END-01", true, "Maps to diagnostic upper gastrointestinal endoscopy for chronic GERD/bleed."],
];

function defaultBreakdown(
  pmjay: boolean,
  specialty: string
): TreatmentSeedItem["breakdown"] {
  if (specialty === "Radiology & Diagnostics") {
    return { consultation: 12, diagnostics: 75, procedure: 0, medicines: 8, followUp: 5 };
  }
  if (!pmjay) {
    return { consultation: 35, diagnostics: 30, procedure: 15, medicines: 12, followUp: 8 };
  }
  return { consultation: 9, diagnostics: 14, procedure: 57, medicines: 14, followUp: 6 };
}

export function build100Treatments(): TreatmentSeedItem[] {
  const core20 = (core20Raw as Array<{
    id: string;
    name: string;
    specialty: string;
    basePrice: number;
    breakdown: TreatmentSeedItem["breakdown"];
    typicalStayDays: number;
    pmjayCovered?: boolean;
    coveredShare?: number;
  }>).map((t) => {
    const meta = CORE_META[t.id] ?? {
      pkg: "GEN-00",
      code: `${t.id.toUpperCase()}`,
      just: "Core seeded procedure benchmark.",
      term: t.name,
    };
    return {
      id: t.id,
      name: t.name,
      specialty: t.specialty,
      basePrice: t.basePrice,
      breakdown: t.breakdown,
      typicalStayDays: t.typicalStayDays,
      pmjayCovered: Boolean(t.pmjayCovered),
      coveredShare: t.coveredShare ?? 0,
      isCore20: true,
      priorityHbp: true,
      suggestedSearchTerm: meta.term,
      hbpPackageCode: meta.pkg,
      hbpProcedureCode: meta.code,
      hbpJustification: meta.just,
    };
  });

  const extra80: TreatmentSeedItem[] = EXTRA_80.map(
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
    ]) => ({
      id,
      name,
      specialty,
      basePrice,
      breakdown: defaultBreakdown(pmjayCovered, specialty),
      typicalStayDays,
      pmjayCovered,
      coveredShare,
      isCore20: false,
      priorityHbp,
      suggestedSearchTerm: name.replace(/\s*\([^)]*\)/g, "").trim(),
      hbpPackageCode,
      hbpProcedureCode,
      hbpJustification,
    })
  );

  return [...core20, ...extra80];
}
