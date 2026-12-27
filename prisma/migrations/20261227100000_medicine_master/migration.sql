-- Medicine master table (global, shared across all shops)
CREATE TABLE "Medicine" (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  salt TEXT,
  strength TEXT,
  form TEXT,
  manufacturer TEXT,
  "hsnCode" TEXT,
  pack TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Medicine_name_key" UNIQUE(name)
);

-- Link Item to Medicine master (optional)
ALTER TABLE "Item" ADD COLUMN "medicineId" INTEGER;
ALTER TABLE "Item" ADD CONSTRAINT "Item_medicineId_fkey"
  FOREIGN KEY ("medicineId") REFERENCES "Medicine"(id) ON DELETE SET NULL;
CREATE INDEX "Item_medicineId_idx" ON "Item"("medicineId");

-- Seed: common Indian pharmacy medicines (NLEM 2022 / DPCO schedule)
INSERT INTO "Medicine" (name, salt, strength, form, pack) VALUES
-- Analgesics / Antipyretics
('Paracetamol 500mg Tablet', 'Paracetamol', '500mg', 'Tablet', '1*10'),
('Paracetamol 650mg Tablet', 'Paracetamol', '650mg', 'Tablet', '1*15'),
('Ibuprofen 400mg Tablet', 'Ibuprofen', '400mg', 'Tablet', '1*10'),
('Diclofenac Sodium 50mg Tablet', 'Diclofenac Sodium', '50mg', 'Tablet', '1*10'),
('Aspirin 75mg Tablet', 'Aspirin', '75mg', 'Tablet', '1*14'),
('Aspirin 150mg Tablet', 'Aspirin', '150mg', 'Tablet', '1*14'),
('Aceclofenac 100mg Tablet', 'Aceclofenac', '100mg', 'Tablet', '1*10'),
('Aceclofenac + Paracetamol Tablet', 'Aceclofenac 100mg + Paracetamol 325mg', '100mg+325mg', 'Tablet', '1*10'),
('Nimesulide 100mg Tablet', 'Nimesulide', '100mg', 'Tablet', '1*10'),
('Mefenamic Acid 500mg Tablet', 'Mefenamic Acid', '500mg', 'Tablet', '1*10'),
('Tramadol 50mg Capsule', 'Tramadol HCl', '50mg', 'Capsule', '1*10'),
('Etoricoxib 60mg Tablet', 'Etoricoxib', '60mg', 'Tablet', '1*10'),
('Etoricoxib 90mg Tablet', 'Etoricoxib', '90mg', 'Tablet', '1*10'),

-- Antibiotics
('Amoxicillin 250mg Capsule', 'Amoxicillin', '250mg', 'Capsule', '1*10'),
('Amoxicillin 500mg Capsule', 'Amoxicillin', '500mg', 'Capsule', '1*10'),
('Amoxicillin + Clavulanic Acid 625mg Tablet', 'Amoxicillin 500mg + Clavulanic Acid 125mg', '625mg', 'Tablet', '1*6'),
('Azithromycin 250mg Tablet', 'Azithromycin', '250mg', 'Tablet', '1*6'),
('Azithromycin 500mg Tablet', 'Azithromycin', '500mg', 'Tablet', '1*3'),
('Ciprofloxacin 250mg Tablet', 'Ciprofloxacin', '250mg', 'Tablet', '1*10'),
('Ciprofloxacin 500mg Tablet', 'Ciprofloxacin', '500mg', 'Tablet', '1*10'),
('Ofloxacin 200mg Tablet', 'Ofloxacin', '200mg', 'Tablet', '1*10'),
('Ofloxacin 400mg Tablet', 'Ofloxacin', '400mg', 'Tablet', '1*10'),
('Levofloxacin 250mg Tablet', 'Levofloxacin', '250mg', 'Tablet', '1*10'),
('Levofloxacin 500mg Tablet', 'Levofloxacin', '500mg', 'Tablet', '1*10'),
('Metronidazole 200mg Tablet', 'Metronidazole', '200mg', 'Tablet', '1*10'),
('Metronidazole 400mg Tablet', 'Metronidazole', '400mg', 'Tablet', '1*10'),
('Doxycycline 100mg Capsule', 'Doxycycline', '100mg', 'Capsule', '1*10'),
('Cephalexin 250mg Capsule', 'Cephalexin', '250mg', 'Capsule', '1*10'),
('Cephalexin 500mg Capsule', 'Cephalexin', '500mg', 'Capsule', '1*10'),
('Cefixime 200mg Tablet', 'Cefixime', '200mg', 'Tablet', '1*10'),
('Cefpodoxime 200mg Tablet', 'Cefpodoxime Proxetil', '200mg', 'Tablet', '1*10'),
('Norfloxacin 400mg Tablet', 'Norfloxacin', '400mg', 'Tablet', '1*10'),
('Clindamycin 300mg Capsule', 'Clindamycin', '300mg', 'Capsule', '1*10'),
('Cotrimoxazole DS Tablet', 'Sulfamethoxazole 800mg + Trimethoprim 160mg', '800/160mg', 'Tablet', '1*10'),
('Nitrofurantoin 100mg Capsule', 'Nitrofurantoin', '100mg', 'Capsule', '1*10'),
('Linezolid 600mg Tablet', 'Linezolid', '600mg', 'Tablet', '1*10'),

-- Antidiabetic
('Metformin 500mg Tablet', 'Metformin HCl', '500mg', 'Tablet', '1*10'),
('Metformin 850mg Tablet', 'Metformin HCl', '850mg', 'Tablet', '1*10'),
('Metformin 1000mg Tablet', 'Metformin HCl', '1000mg', 'Tablet', '1*10'),
('Glimepiride 1mg Tablet', 'Glimepiride', '1mg', 'Tablet', '1*10'),
('Glimepiride 2mg Tablet', 'Glimepiride', '2mg', 'Tablet', '1*10'),
('Glipizide 5mg Tablet', 'Glipizide', '5mg', 'Tablet', '1*10'),
('Gliclazide 80mg Tablet', 'Gliclazide', '80mg', 'Tablet', '1*10'),
('Sitagliptin 100mg Tablet', 'Sitagliptin', '100mg', 'Tablet', '1x7'),
('Voglibose 0.2mg Tablet', 'Voglibose', '0.2mg', 'Tablet', '1*10'),
('Voglibose 0.3mg Tablet', 'Voglibose', '0.3mg', 'Tablet', '1*10'),
('Pioglitazone 15mg Tablet', 'Pioglitazone', '15mg', 'Tablet', '1*10'),
('Teneligliptin 20mg Tablet', 'Teneligliptin', '20mg', 'Tablet', '1*10'),
('Dapagliflozin 10mg Tablet', 'Dapagliflozin', '10mg', 'Tablet', '1*14'),
('Empagliflozin 25mg Tablet', 'Empagliflozin', '25mg', 'Tablet', '1*10'),

-- Antihypertensive / Cardiovascular
('Amlodipine 5mg Tablet', 'Amlodipine', '5mg', 'Tablet', '1*10'),
('Amlodipine 10mg Tablet', 'Amlodipine', '10mg', 'Tablet', '1*10'),
('Atenolol 50mg Tablet', 'Atenolol', '50mg', 'Tablet', '1*14'),
('Metoprolol 25mg Tablet', 'Metoprolol Succinate', '25mg', 'Tablet', '1*10'),
('Metoprolol 50mg Tablet', 'Metoprolol Succinate', '50mg', 'Tablet', '1*10'),
('Losartan 25mg Tablet', 'Losartan Potassium', '25mg', 'Tablet', '1*10'),
('Losartan 50mg Tablet', 'Losartan Potassium', '50mg', 'Tablet', '1*10'),
('Telmisartan 20mg Tablet', 'Telmisartan', '20mg', 'Tablet', '1*10'),
('Telmisartan 40mg Tablet', 'Telmisartan', '40mg', 'Tablet', '1*10'),
('Telmisartan 80mg Tablet', 'Telmisartan', '80mg', 'Tablet', '1*10'),
('Ramipril 2.5mg Tablet', 'Ramipril', '2.5mg', 'Tablet', '1*10'),
('Ramipril 5mg Tablet', 'Ramipril', '5mg', 'Tablet', '1*10'),
('Enalapril 5mg Tablet', 'Enalapril', '5mg', 'Tablet', '1*10'),
('Cilnidipine 5mg Tablet', 'Cilnidipine', '5mg', 'Tablet', '1*10'),
('Cilnidipine 10mg Tablet', 'Cilnidipine', '10mg', 'Tablet', '1*10'),
('Hydrochlorothiazide 12.5mg Tablet', 'Hydrochlorothiazide', '12.5mg', 'Tablet', '1*10'),
('Furosemide 40mg Tablet', 'Furosemide', '40mg', 'Tablet', '1*10'),
('Spironolactone 25mg Tablet', 'Spironolactone', '25mg', 'Tablet', '1*10'),
('Atorvastatin 10mg Tablet', 'Atorvastatin', '10mg', 'Tablet', '1*10'),
('Atorvastatin 20mg Tablet', 'Atorvastatin', '20mg', 'Tablet', '1*10'),
('Atorvastatin 40mg Tablet', 'Atorvastatin', '40mg', 'Tablet', '1*10'),
('Rosuvastatin 5mg Tablet', 'Rosuvastatin', '5mg', 'Tablet', '1*10'),
('Rosuvastatin 10mg Tablet', 'Rosuvastatin', '10mg', 'Tablet', '1*10'),
('Rosuvastatin 20mg Tablet', 'Rosuvastatin', '20mg', 'Tablet', '1*10'),
('Clopidogrel 75mg Tablet', 'Clopidogrel', '75mg', 'Tablet', '1*10'),
('Digoxin 0.25mg Tablet', 'Digoxin', '0.25mg', 'Tablet', '1*10'),
('Warfarin 1mg Tablet', 'Warfarin Sodium', '1mg', 'Tablet', '1*10'),
('Warfarin 5mg Tablet', 'Warfarin Sodium', '5mg', 'Tablet', '1*10'),
('Nitroglycerin 0.5mg Sublingual Tablet', 'Nitroglycerin', '0.5mg', 'Tablet', '1*30'),
('Prazosin 2.5mg Tablet', 'Prazosin', '2.5mg', 'Tablet', '1*10'),

-- Gastrointestinal
('Pantoprazole 40mg Tablet', 'Pantoprazole', '40mg', 'Tablet', '1*10'),
('Omeprazole 20mg Capsule', 'Omeprazole', '20mg', 'Capsule', '1*10'),
('Rabeprazole 20mg Tablet', 'Rabeprazole', '20mg', 'Tablet', '1*10'),
('Esomeprazole 40mg Tablet', 'Esomeprazole', '40mg', 'Tablet', '1*10'),
('Domperidone 10mg Tablet', 'Domperidone', '10mg', 'Tablet', '1*10'),
('Ondansetron 4mg Tablet', 'Ondansetron', '4mg', 'Tablet', '1*10'),
('Ranitidine 150mg Tablet', 'Ranitidine', '150mg', 'Tablet', '1*10'),
('Sucralfate 1g Tablet', 'Sucralfate', '1g', 'Tablet', '1*10'),
('Loperamide 2mg Capsule', 'Loperamide', '2mg', 'Capsule', '1*10'),
('Dicyclomine 20mg Tablet', 'Dicyclomine', '20mg', 'Tablet', '1*10'),
('Drotaverine 80mg Tablet', 'Drotaverine HCl', '80mg', 'Tablet', '1*10'),
('Mebeverine 135mg Tablet', 'Mebeverine HCl', '135mg', 'Tablet', '1*10'),
('Pantoprazole + Domperidone Capsule', 'Pantoprazole 40mg + Domperidone 30mg', '40mg+30mg', 'Capsule', '1*10'),

-- Antiallergic / Antihistamines
('Cetirizine 10mg Tablet', 'Cetirizine', '10mg', 'Tablet', '1*10'),
('Levocetirizine 5mg Tablet', 'Levocetirizine', '5mg', 'Tablet', '1*10'),
('Fexofenadine 120mg Tablet', 'Fexofenadine', '120mg', 'Tablet', '1*10'),
('Fexofenadine 180mg Tablet', 'Fexofenadine', '180mg', 'Tablet', '1*10'),
('Montelukast 10mg Tablet', 'Montelukast', '10mg', 'Tablet', '1*10'),
('Montelukast + Levocetirizine Tablet', 'Montelukast 10mg + Levocetirizine 5mg', '10mg+5mg', 'Tablet', '1*10'),
('Chlorpheniramine 4mg Tablet', 'Chlorpheniramine Maleate', '4mg', 'Tablet', '1*10'),
('Hydroxyzine 25mg Tablet', 'Hydroxyzine HCl', '25mg', 'Tablet', '1*10'),

-- Respiratory
('Salbutamol 2mg Tablet', 'Salbutamol', '2mg', 'Tablet', '1*10'),
('Salbutamol Inhaler 100mcg', 'Salbutamol', '100mcg', 'Inhaler', '200 doses'),
('Budesonide Inhaler 200mcg', 'Budesonide', '200mcg', 'Inhaler', '200 doses'),
('Theophylline 200mg Tablet', 'Theophylline', '200mg', 'Tablet', '1*10'),
('Ambroxol 30mg Tablet', 'Ambroxol HCl', '30mg', 'Tablet', '1*10'),
('Bromhexine 8mg Tablet', 'Bromhexine HCl', '8mg', 'Tablet', '1*10'),
('Dextromethorphan 10mg Tablet', 'Dextromethorphan', '10mg', 'Tablet', '1*10'),
('Deriphylline Tablet', 'Etofylline 77mg + Theophylline 23mg', '100mg', 'Tablet', '1*10'),

-- Vitamins / Supplements
('Vitamin B Complex Tablet', 'Vitamin B Complex', '', 'Tablet', '1*20'),
('Vitamin C 500mg Tablet', 'Ascorbic Acid', '500mg', 'Tablet', '1*10'),
('Calcium + Vitamin D3 Tablet', 'Calcium Carbonate 500mg + Vitamin D3 250IU', '500mg+250IU', 'Tablet', '1*15'),
('Iron + Folic Acid Tablet', 'Ferrous Sulphate 100mg + Folic Acid 0.5mg', '100mg+0.5mg', 'Tablet', '1*10'),
('Multivitamin Tablet', 'Multivitamin + Multimineral', '', 'Tablet', '1*15'),
('Vitamin D3 60000IU Capsule', 'Cholecalciferol', '60000IU', 'Capsule', '1x4'),
('Zinc 20mg Tablet', 'Zinc Sulphate', '20mg', 'Tablet', '1*10'),
('Vitamin E 400mg Capsule', 'Tocopheryl Acetate', '400mg', 'Capsule', '1*10'),
('Folic Acid 5mg Tablet', 'Folic Acid', '5mg', 'Tablet', '1*20'),
('Calcium Carbonate 500mg Tablet', 'Calcium Carbonate', '500mg', 'Tablet', '1*10'),
('Methylcobalamin 1500mcg Tablet', 'Methylcobalamin', '1500mcg', 'Tablet', '1*10'),
('B12 + Folic Acid + Pyridoxine Tablet', 'Methylcobalamin 1500mcg + Folic Acid 5mg + Pyridoxine 20mg', '', 'Tablet', '1*10'),

-- Antifungal
('Fluconazole 150mg Tablet', 'Fluconazole', '150mg', 'Tablet', '1*1'),
('Fluconazole 200mg Tablet', 'Fluconazole', '200mg', 'Tablet', '1x4'),
('Itraconazole 100mg Capsule', 'Itraconazole', '100mg', 'Capsule', '1x4'),
('Terbinafine 250mg Tablet', 'Terbinafine', '250mg', 'Tablet', '1x7'),
('Ketoconazole 200mg Tablet', 'Ketoconazole', '200mg', 'Tablet', '1*10'),
('Clotrimazole 1% Cream 15g', 'Clotrimazole', '1%', 'Cream', '15g'),

-- Corticosteroids
('Prednisolone 5mg Tablet', 'Prednisolone', '5mg', 'Tablet', '1*10'),
('Prednisolone 10mg Tablet', 'Prednisolone', '10mg', 'Tablet', '1*10'),
('Dexamethasone 0.5mg Tablet', 'Dexamethasone', '0.5mg', 'Tablet', '1*10'),
('Methylprednisolone 4mg Tablet', 'Methylprednisolone', '4mg', 'Tablet', '1*10'),
('Deflazacort 6mg Tablet', 'Deflazacort', '6mg', 'Tablet', '1*6'),

-- Musculoskeletal / Pain
('Thiocolchicoside 4mg Tablet', 'Thiocolchicoside', '4mg', 'Tablet', '1*10'),
('Tizanidine 2mg Tablet', 'Tizanidine', '2mg', 'Tablet', '1*10'),
('Diclofenac Gel 1% 30g', 'Diclofenac Diethylamine', '1%', 'Gel', '30g'),
('Piroxicam 20mg Capsule', 'Piroxicam', '20mg', 'Capsule', '1*10'),
('Colchicine 0.5mg Tablet', 'Colchicine', '0.5mg', 'Tablet', '1*10'),
('Allopurinol 100mg Tablet', 'Allopurinol', '100mg', 'Tablet', '1*10'),
('Allopurinol 300mg Tablet', 'Allopurinol', '300mg', 'Tablet', '1*10'),

-- Dermatological
('Mupirocin 2% Ointment 5g', 'Mupirocin', '2%', 'Ointment', '5g'),
('Clobetasol 0.05% Cream 15g', 'Clobetasol Propionate', '0.05%', 'Cream', '15g'),
('Betamethasone Cream 15g', 'Betamethasone Valerate', '0.1%', 'Cream', '15g'),
('Permethrin 5% Lotion 60ml', 'Permethrin', '5%', 'Lotion', '60ml'),
('Calamine Lotion 100ml', 'Calamine', '', 'Lotion', '100ml'),
('Silver Sulfadiazine 1% Cream 25g', 'Silver Sulfadiazine', '1%', 'Cream', '25g'),
('Fusidic Acid 2% Cream 10g', 'Fusidic Acid', '2%', 'Cream', '10g'),

-- Psychiatric / Neurological
('Escitalopram 10mg Tablet', 'Escitalopram', '10mg', 'Tablet', '1*10'),
('Sertraline 50mg Tablet', 'Sertraline', '50mg', 'Tablet', '1*10'),
('Fluoxetine 20mg Capsule', 'Fluoxetine', '20mg', 'Capsule', '1*10'),
('Alprazolam 0.25mg Tablet', 'Alprazolam', '0.25mg', 'Tablet', '1*10'),
('Alprazolam 0.5mg Tablet', 'Alprazolam', '0.5mg', 'Tablet', '1*10'),
('Clonazepam 0.5mg Tablet', 'Clonazepam', '0.5mg', 'Tablet', '1*10'),
('Amitriptyline 25mg Tablet', 'Amitriptyline', '25mg', 'Tablet', '1*10'),
('Gabapentin 300mg Capsule', 'Gabapentin', '300mg', 'Capsule', '1*10'),
('Pregabalin 75mg Capsule', 'Pregabalin', '75mg', 'Capsule', '1*10'),
('Pregabalin 150mg Capsule', 'Pregabalin', '150mg', 'Capsule', '1*10'),
('Carbamazepine 200mg Tablet', 'Carbamazepine', '200mg', 'Tablet', '1*10'),
('Phenytoin 100mg Tablet', 'Phenytoin Sodium', '100mg', 'Tablet', '1*10'),
('Levetiracetam 500mg Tablet', 'Levetiracetam', '500mg', 'Tablet', '1*10'),
('Sodium Valproate 200mg Tablet', 'Sodium Valproate', '200mg', 'Tablet', '1*10'),
('Olanzapine 5mg Tablet', 'Olanzapine', '5mg', 'Tablet', '1*10'),
('Risperidone 2mg Tablet', 'Risperidone', '2mg', 'Tablet', '1*10'),

-- Thyroid
('Levothyroxine 25mcg Tablet', 'Levothyroxine Sodium', '25mcg', 'Tablet', '1*50'),
('Levothyroxine 50mcg Tablet', 'Levothyroxine Sodium', '50mcg', 'Tablet', '1*50'),
('Levothyroxine 75mcg Tablet', 'Levothyroxine Sodium', '75mcg', 'Tablet', '1*50'),
('Levothyroxine 100mcg Tablet', 'Levothyroxine Sodium', '100mcg', 'Tablet', '1*50'),
('Carbimazole 5mg Tablet', 'Carbimazole', '5mg', 'Tablet', '1*10'),

-- Eye / Ear / Nasal
('Ciprofloxacin 0.3% Eye Drops 5ml', 'Ciprofloxacin', '0.3%', 'Eye Drops', '5ml'),
('Moxifloxacin 0.5% Eye Drops 5ml', 'Moxifloxacin', '0.5%', 'Eye Drops', '5ml'),
('Tobramycin 0.3% Eye Drops 5ml', 'Tobramycin', '0.3%', 'Eye Drops', '5ml'),
('Timolol 0.5% Eye Drops 5ml', 'Timolol Maleate', '0.5%', 'Eye Drops', '5ml'),
('Ofloxacin 0.3% Ear Drops 5ml', 'Ofloxacin', '0.3%', 'Ear Drops', '5ml'),
('Artificial Tears Eye Drops 10ml', 'Carboxymethylcellulose', '0.5%', 'Eye Drops', '10ml'),

-- Antiparasitic / Antimalarial
('Albendazole 400mg Tablet', 'Albendazole', '400mg', 'Tablet', '1*1'),
('Ivermectin 12mg Tablet', 'Ivermectin', '12mg', 'Tablet', '1*1'),
('Mebendazole 100mg Tablet', 'Mebendazole', '100mg', 'Tablet', '1*6'),
('Hydroxychloroquine 200mg Tablet', 'Hydroxychloroquine Sulfate', '200mg', 'Tablet', '1*10'),

-- Urological
('Tamsulosin 0.4mg Capsule', 'Tamsulosin HCl', '0.4mg', 'Capsule', '1*10'),
('Silodosin 8mg Capsule', 'Silodosin', '8mg', 'Capsule', '1*10'),
('Finasteride 5mg Tablet', 'Finasteride', '5mg', 'Tablet', '1*10'),
('Dutasteride 0.5mg Capsule', 'Dutasteride', '0.5mg', 'Capsule', '1*10'),
('Tadalafil 5mg Tablet', 'Tadalafil', '5mg', 'Tablet', '1*10'),

-- Anti-infective topical
('Povidone Iodine 5% Solution 500ml', 'Povidone Iodine', '5%', 'Solution', '500ml'),
('Hydrogen Peroxide 3% Solution 100ml', 'Hydrogen Peroxide', '3%', 'Solution', '100ml'),

-- Syrups / Oral liquids
('Paracetamol 250mg/5ml Syrup 60ml', 'Paracetamol', '250mg/5ml', 'Syrup', '60ml'),
('Amoxicillin 250mg/5ml Syrup 60ml', 'Amoxicillin', '250mg/5ml', 'Syrup', '60ml'),
('Cetirizine 5mg/5ml Syrup 60ml', 'Cetirizine', '5mg/5ml', 'Syrup', '60ml'),
('Cough Syrup (Dextromethorphan) 100ml', 'Dextromethorphan HBr', '10mg/5ml', 'Syrup', '100ml'),
('Lactulose Solution 200ml', 'Lactulose', '10g/15ml', 'Syrup', '200ml'),
('Domperidone 1mg/ml Syrup 30ml', 'Domperidone', '1mg/ml', 'Syrup', '30ml'),
('Ondansetron 2mg/5ml Syrup 30ml', 'Ondansetron', '2mg/5ml', 'Syrup', '30ml'),
('Multivitamin Syrup 200ml', 'Multivitamin', '', 'Syrup', '200ml'),
('Iron Syrup (Ferrous Ascorbate) 150ml', 'Ferrous Ascorbate', '30mg/5ml', 'Syrup', '150ml'),
('ORS Sachet', 'Oral Rehydration Salts', '', 'Sachet', '21.8g'),
('Ambroxol 15mg/5ml Syrup 100ml', 'Ambroxol HCl', '15mg/5ml', 'Syrup', '100ml'),

-- Injectables (common)
('Ceftriaxone 1g Injection', 'Ceftriaxone Sodium', '1g', 'Injection', '1 Vial'),
('Amikacin 500mg Injection', 'Amikacin Sulfate', '500mg', 'Injection', '2ml'),
('Diclofenac 75mg Injection', 'Diclofenac Sodium', '75mg', 'Injection', '3ml'),
('Ondansetron 4mg Injection', 'Ondansetron', '4mg', 'Injection', '2ml'),
('Dexamethasone 4mg Injection', 'Dexamethasone', '4mg', 'Injection', '1ml'),
('Ranitidine 50mg Injection', 'Ranitidine', '50mg', 'Injection', '2ml'),
('Pantoprazole 40mg Injection', 'Pantoprazole', '40mg', 'Injection', '1 Vial'),
('Insulin Human Regular 40IU/ml 10ml', 'Insulin Human Regular', '40IU/ml', 'Injection', '10ml'),
('Insulin Human Mixtard 40IU/ml 10ml', 'Insulin Human 30/70', '40IU/ml', 'Injection', '10ml'),

-- Miscellaneous
('Methotrexate 2.5mg Tablet', 'Methotrexate', '2.5mg', 'Tablet', '1*10'),
('Febuxostat 40mg Tablet', 'Febuxostat', '40mg', 'Tablet', '1*10'),
('Febuxostat 80mg Tablet', 'Febuxostat', '80mg', 'Tablet', '1*10'),

-- Fixed-dose combos popular in India
('Glimepiride + Metformin 1/500mg Tablet', 'Glimepiride 1mg + Metformin 500mg', '1mg+500mg', 'Tablet', '1*10'),
('Glimepiride + Metformin 2/500mg Tablet', 'Glimepiride 2mg + Metformin 500mg', '2mg+500mg', 'Tablet', '1*10'),
('Telmisartan + Amlodipine 40/5mg Tablet', 'Telmisartan 40mg + Amlodipine 5mg', '40mg+5mg', 'Tablet', '1*10'),
('Telmisartan + Hydrochlorothiazide 40/12.5mg Tablet', 'Telmisartan 40mg + Hydrochlorothiazide 12.5mg', '40mg+12.5mg', 'Tablet', '1*10'),
('Losartan + Hydrochlorothiazide 50/12.5mg Tablet', 'Losartan 50mg + Hydrochlorothiazide 12.5mg', '50mg+12.5mg', 'Tablet', '1*10'),
('Atorvastatin + Clopidogrel 10/75mg Capsule', 'Atorvastatin 10mg + Clopidogrel 75mg', '10mg+75mg', 'Capsule', '1*10'),
('Rosuvastatin + Aspirin 10/75mg Capsule', 'Rosuvastatin 10mg + Aspirin 75mg', '10mg+75mg', 'Capsule', '1*10'),
('Pantoprazole + Levosulpiride Capsule', 'Pantoprazole 40mg + Levosulpiride 75mg', '40mg+75mg', 'Capsule', '1*10'),
('Aceclofenac + Paracetamol + Serratiopeptidase Tablet', 'Aceclofenac 100mg + Paracetamol 325mg + Serratiopeptidase 15mg', '100+325+15mg', 'Tablet', '1*10'),
('Ofloxacin + Ornidazole Tablet', 'Ofloxacin 200mg + Ornidazole 500mg', '200mg+500mg', 'Tablet', '1*10'),
('Cefixime + Ofloxacin Tablet', 'Cefixime 200mg + Ofloxacin 200mg', '200mg+200mg', 'Tablet', '1*10'),
('Rabeprazole + Domperidone Capsule', 'Rabeprazole 20mg + Domperidone 30mg', '20mg+30mg', 'Capsule', '1*10')
ON CONFLICT (name) DO NOTHING;

-- Update hb_item_stock_upsert to link medicineId when creating Item
create or replace function hb_item_stock_upsert(
  p_shop_id text, p_item_name text, p_pack text, p_batch text,
  p_qty numeric, p_units integer, p_mrp numeric, p_exp_date timestamp
) returns void language plpgsql as $$
declare
  v_item_id text;
  v_batch text := upper(nullif(btrim(coalesce(p_batch,'')), ''));
begin
  select i.id into v_item_id
  from "Item" i
  where i."shopId" = p_shop_id and lower(i.name) = lower(btrim(coalesce(p_item_name,'')));

  if v_item_id is null then
    insert into "Item"(id, "shopId", name, pack, "medicineId", "updatedAt")
    values (
      gen_random_uuid()::text, p_shop_id, btrim(p_item_name),
      nullif(btrim(coalesce(p_pack,'')),''),
      (select id from "Medicine" where lower(name) = lower(btrim(coalesce(p_item_name,''))) limit 1),
      now()
    )
    on conflict ("shopId", name) do update set "updatedAt" = now()
    returning id into v_item_id;
  end if;

  update "ItemStock" s
  set qty = s.qty + coalesce(p_qty,0),
      units = coalesce(s.units,0) + coalesce(p_units,0),
      pack = coalesce(nullif(btrim(coalesce(p_pack,'')),''), s.pack),
      mrp = coalesce(p_mrp, s.mrp),
      "expDate" = coalesce(p_exp_date, s."expDate"),
      "updatedAt" = now()
  where s."shopId" = p_shop_id
    and s."itemId" = v_item_id
    and ((s.batch is null and v_batch is null) or s.batch = v_batch);

  if not found then
    insert into "ItemStock"(id, "shopId", "itemId", batch, pack, qty, units, mrp, "expDate", "updatedAt")
    values (gen_random_uuid()::text, p_shop_id, v_item_id, v_batch, nullif(btrim(coalesce(p_pack,'')),''), coalesce(p_qty,0), coalesce(p_units,0), p_mrp, p_exp_date, now());
  end if;
end;
$$;

-- Updated hb_items_list: includes Medicine master + "my only" filter
drop function if exists hb_items_list(text, text);
drop function if exists hb_items_list(text, text, boolean);
create or replace function hb_items_list(
  p_shop_id text,
  p_search text default '',
  p_my_only boolean default false
)
returns table (
  id text, name text, pack text, location text, manufacturer text, description text,
  group_id text, group_name text, updated_at timestamp, barcode text, reorder_level numeric,
  source text, medicine_id integer, salt text
)
language sql stable as $$
  -- Shop's own items
  select
    i.id, i.name, i.pack, i.location, i.manufacturer, i.description,
    i."groupId", g.name, i."updatedAt", i.barcode, i."reorderLevel",
    'item'::text, i."medicineId", m.salt
  from "Item" i
  left join "Group" g on g.id = i."groupId"
  left join "Medicine" m on m.id = i."medicineId"
  where i."shopId" = p_shop_id
    and (
      coalesce(p_search, '') = ''
      or i.name ilike '%' || p_search || '%'
      or coalesce(i.manufacturer, '') ilike '%' || p_search || '%'
      or coalesce(g.name, '') ilike '%' || p_search || '%'
      or coalesce(i.barcode, '') ilike '%' || p_search || '%'
      or coalesce(m.salt, '') ilike '%' || p_search || '%'
    )
    and (
      not p_my_only
      or exists (
        select 1 from "ItemStock" s
        where s."itemId" = i.id and s."shopId" = p_shop_id and s.qty > 0
      )
    )

  union all

  -- Global medicines not yet in this shop's items
  select
    null::text, med.name, med.pack, null::text, med.manufacturer, null::text,
    null::text, null::text, med."createdAt", null::text, null::numeric,
    'medicine'::text, med.id, med.salt
  from "Medicine" med
  where not p_my_only
    and not exists (
      select 1 from "Item" i
      where i."shopId" = p_shop_id and lower(i.name) = lower(med.name)
    )
    and (
      coalesce(p_search, '') = ''
      or med.name ilike '%' || p_search || '%'
      or coalesce(med.salt, '') ilike '%' || p_search || '%'
      or coalesce(med.manufacturer, '') ilike '%' || p_search || '%'
    )

  order by 2 asc;
$$;
