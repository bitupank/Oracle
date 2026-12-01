/* Prototype demo content. Every listing, project, agent and lender below is fictional sample data. */
(function (root) {
  'use strict';
  const P = (root.PGProto = root.PGProto || {});
  const L = (kind, title, addr, beds, baths, size, price, tenure, mrt, quote, agent, tag) => ({ kind, title, addr, beds, baths, size, price, tenure, mrt, quote, agent, tag: tag || '' });
  const A = (name, agency, rate, rev, deals, reg) => ({ name, agency, rate, rev, deals, reg });
  const PJ = (name, dev, addr, from, beds, size, tags, mrt, tag) => ({ name, dev, addr, from, beds, size, tags, mrt, tagline: tag });
  const LD = (name, kind, rate, note, tenure, ltv) => ({ name, kind, rate, note, tenure, ltv });

  P.DEMO = {
    SG: {
      areas: ['Tampines', 'Punggol', 'Bukit Timah', 'Jurong East', 'Queenstown', 'Marine Parade'],
      suggest: [['Tampines', 'Area · HDB town'], ['Tampines MRT', 'MRT station'], ['Tampines Green Vista', 'Project · D18'], ['Tampines Street 41', 'Street']],
      sale: [
        L('condo', 'Harbourview Residences', '12 Marine Parade Road · D15', 3, 2, 1001, 2150000, '99-year leasehold', '4 mins (310 m) from Marine Parade MRT', 'Corner unit, high floor, sea view', 0, 'Verified'),
        L('hdb', 'Blk 412 Tampines Street 41', '4-room HDB flat · Tampines', 3, 2, 969, 668000, '99-year leasehold', '7 mins (520 m) from Tampines MRT', 'Well kept, near hawker centre and school', 1),
        L('condo', 'The Marlow at Newton', '8 Cairnhill Rise · D9', 2, 1, 667, 1380000, 'Freehold', '3 mins (240 m) from Newton MRT', 'Walk to Orchard, bright and airy', 2, 'Verified'),
        L('hdb', 'Blk 305 Punggol Walk', '5-room HDB flat · Punggol', 3, 2, 1184, 760000, '99-year leasehold', '5 mins (390 m) from Punggol MRT', 'High floor, waterway view', 3),
        L('landed', 'Terrace house, Jalan Sample', 'Bukit Timah · D21', 4, 4, 2400, 4900000, 'Freehold', '12 mins (900 m) from Beauty World MRT', 'Rebuilt 2019, private lift', 0),
        L('condo', 'Parkline Suites', '20 Jurong East Street 21 · D22', 1, 1, 463, 905000, '99-year leasehold', '2 mins (150 m) from Jurong East MRT', 'Investor-friendly, steady rental demand', 2, 'Developer Listing'),
      ],
      rent: [
        L('condo', 'Harbourview Residences', '12 Marine Parade Road · D15', 2, 2, 753, 4800, '', '4 mins (310 m) from Marine Parade MRT', 'Fully furnished, near top schools', 0, 'Verified'),
        L('hdb', 'Blk 412 Tampines Street 41', 'Common room · Tampines', 1, 1, 130, 1200, '', '7 mins (520 m) from Tampines MRT', 'Utilities included, no agent fee for tenant', 1),
        L('condo', 'The Marlow at Newton', '8 Cairnhill Rise · D9', 3, 2, 1055, 7500, '', '3 mins (240 m) from Newton MRT', 'Family-ready, pet-friendly', 2),
        L('hdb', 'Blk 305 Punggol Walk', '4-room HDB flat · Punggol', 3, 2, 936, 3900, '', '5 mins (390 m) from Punggol MRT', 'Whole unit, MOP-eligible landlord', 3),
        L('condo', 'Parkline Suites', 'Studio · Jurong East', 1, 1, 420, 3200, '', '2 mins (150 m) from Jurong East MRT', 'Walk to JEM, move-in ready', 2),
      ],
      projects: [
        PJ('Marina Row Residences', 'Sample Developments Pte Ltd', 'Marina Row · D1', null, '1, 2, 3, 4, 5+ bed', '474 - 2,659 sqft', ['New Project: 2030', 'Condominium'], '2 mins (180 m) from Havelock MRT', 'Your home above, your world apart'),
        PJ('Tampines Green Vista', 'Harbour Land Group', 'Tampines Avenue 11 · D18', 1280000, '1, 2, 3, 4 bed', '419 - 1,238 sqft', ['New Project: 2029', 'Condominium'], '4 mins (300 m) from Tampines East MRT', 'Green living by the park'),
        PJ('Queenstown Heights', 'Orchid Property Holdings', 'Commonwealth Avenue · D3', 1650000, '1, 2, 3 bed', '506 - 1,184 sqft', ['New Project: 2031', 'Condominium'], '3 mins (230 m) from Queenstown MRT', 'Heritage estate, new skyline'),
      ],
      agents: [A('Alicia Tan', 'Harbour Realty', 4.9, 38, 214, 'CEA R05••••J'), A('Daniel Lim', 'Orchid Property Group', 4.7, 21, 96, 'CEA R06••••C'), A('Priya Nair', 'Merlion Homes', 4.8, 54, 301, 'CEA R04••••B'), A('Marcus Goh', 'Sample Realty', 4.6, 12, 41, 'CEA R07••••E')],
      lenders: [LD('HDB concessionary loan', 'Government', '2.60%', 'CPF OA rate + 0.1%, set by HDB', '25 years', '75% LTV'), LD('Bank A (sample)', 'Bank', '2.25% fixed 2 yrs', 'Then floating, lock-in 2 years', '30 years', '75% LTV'), LD('Bank B (sample)', 'Bank', '2.40% floating', 'Reprice free after 12 months', '30 years', '75% LTV')],
    },
    MY: {
      areas: ['Cheras', 'Mont Kiara', 'Bangsar South', 'Setia Alam', 'Puchong', 'Johor Bahru'],
      suggest: [['Cheras', 'Area · Kuala Lumpur'], ['Cheras South', 'Area · Selangor'], ['Taman Connaught', 'Neighbourhood'], ['Residensi Cheras Sample', 'Project']],
      sale: [
        L('condo', 'Residensi Cheras Hijau', 'Cheras, Kuala Lumpur', 3, 2, 980, 520000, 'Leasehold', '6 mins (450 m) from Taman Connaught MRT', 'Below market, ready to move in', 0, 'Verified'),
        L('condo', 'Mont Kiara Sample Suites', 'Mont Kiara, Kuala Lumpur', 2, 2, 1120, 890000, 'Freehold', '', 'Fully furnished, near international schools', 1),
        L('house', '2-storey terrace, Setia Alam', 'Shah Alam, Selangor', 4, 3, 1800, 780000, 'Freehold', '', 'Corner lot, extended kitchen', 2),
        L('condo', 'Bangsar South Loft', 'Bangsar South, Kuala Lumpur', 1, 1, 640, 610000, 'Leasehold', '3 mins (210 m) from Kerinchi LRT', 'Walk to office towers', 3),
        L('condo', 'Puchong Lakeside Residences', 'Puchong, Selangor', 3, 2, 1050, 465000, 'Leasehold', '', 'Developer rebate included', 0, 'Developer Listing'),
      ],
      rent: [
        L('condo', 'Residensi Cheras Hijau', 'Cheras, Kuala Lumpur', 3, 2, 980, 2300, '', '6 mins (450 m) from Taman Connaught MRT', 'Partly furnished, 2 car parks', 0, 'Verified'),
        L('condo', 'Mont Kiara Sample Suites', 'Mont Kiara, Kuala Lumpur', 2, 2, 1120, 3800, '', '', 'Pool view, fully furnished', 1),
        L('house', '2-storey terrace, Setia Alam', 'Shah Alam, Selangor', 4, 3, 1800, 2600, '', '', 'Family home, quiet street', 2),
        L('condo', 'Bangsar South Loft', 'Bangsar South, Kuala Lumpur', 1, 1, 640, 2900, '', '3 mins (210 m) from Kerinchi LRT', 'Short-stay friendly', 3),
      ],
      projects: [
        PJ('Residensi Cheras Hijau', 'Sample Land Bhd', 'Cheras, Kuala Lumpur', 498000, '2, 3 bed', '850 - 1,100 sqft', ['New Project: 2028', 'Serviced residence'], '5 mins from Cheras LRT', 'Affordable living near the MRT'),
        PJ('Setia Alam Greens', 'Harbour Development Bhd', 'Shah Alam, Selangor', 720000, '3, 4 bed', '1,600 - 2,100 sqft', ['New Project: 2027', 'Landed'], '', 'Gated and guarded township homes'),
        PJ('Puchong Lakeside Residences', 'Orchid Land Sdn Bhd', 'Puchong, Selangor', 440000, '2, 3 bed', '900 - 1,150 sqft', ['New Project: 2029', 'Condominium'], '', 'Lakeside living with developer rebate'),
      ],
      agents: [A('Aisha Rahman', 'Sample Realty Sdn Bhd', 4.8, 29, 118, 'REN 12••• · E 1234'), A('Wei Ming Tan', 'Harbour Properties', 4.7, 17, 76, 'REN 22••• · E 0911'), A('Kumar Selvam', 'Orchid Realty', 4.6, 9, 44, 'REN 31••• · E 2250'), A('Nur Aina', 'Merlion Estate Agents', 4.9, 41, 187, 'REN 08••• · E 1790')],
      lenders: [LD('Bank A (sample)', 'Bank', 'BR + 0.9%', 'Floating, 35-year maximum tenure', '35 years', '90% LTV'), LD('Bank B (sample)', 'Bank', 'BR + 1.0%', 'Lawyer fees can be rolled in with fewer upfront costs', '35 years', '90% LTV'), LD('Islamic financing (sample)', 'Bank', 'Effective profit rate 4.4%', 'Shariah-compliant home financing', '30 years', '90% LTV')],
    },
    TH: {
      areas: ['Sukhumvit', 'Ratchada', 'Bang Na', 'Sathorn', 'Ari', 'Phuket'],
      suggest: [['Sukhumvit', 'Area · Bangkok'], ['BTS Thong Lo', 'BTS station'], ['Ideo Sample Sukhumvit', 'Project'], ['Sukhumvit 24', 'Road']],
      sale: [
        L('condo', 'Ideo Sample Sukhumvit', 'Sukhumvit 24, Bangkok', 1, 1, 34, 4200000, 'Freehold', '3 mins (240 m) from BTS Phrom Phong', 'Foreign quota available, high floor', 0, 'Verified'),
        L('condo', 'Noble Sample Ratchada', 'Ratchadaphisek, Bangkok', 2, 2, 62, 6800000, 'Freehold', '5 mins (400 m) from MRT Phra Ram 9', 'Corner room, city view', 1),
        L('house', 'Townhome, Bang Na', 'Bang Na, Bangkok', 3, 3, 150, 5900000, 'Freehold', '', 'Near expressway, 2 car spaces', 2),
        L('condo', 'The Sample Sathorn', 'Sathorn, Bangkok', 2, 2, 78, 11500000, 'Freehold', '2 mins (150 m) from BTS Chong Nonsi', 'Luxury, river view', 3, 'Developer Listing'),
      ],
      rent: [
        L('condo', 'Ideo Sample Sukhumvit', 'Sukhumvit 24, Bangkok', 1, 1, 34, 24000, '', '3 mins (240 m) from BTS Phrom Phong', 'Fully furnished, pet allowed', 0, 'Verified'),
        L('condo', 'Noble Sample Ratchada', 'Ratchadaphisek, Bangkok', 2, 2, 62, 32000, '', '5 mins (400 m) from MRT Phra Ram 9', 'Gym and pool included', 1),
        L('condo', 'The Sample Sathorn', 'Sathorn, Bangkok', 2, 2, 78, 55000, '', '2 mins (150 m) from BTS Chong Nonsi', 'Long lease preferred', 3),
      ],
      projects: [
        PJ('Ideo Sample Sukhumvit', 'Sample Property PLC', 'Sukhumvit 24, Bangkok', 3900000, '1, 2 bed', '28 - 65 sqm', ['New Condo: 2028', 'Foreign quota'], '3 mins from BTS Phrom Phong', 'Live above the BTS'),
        PJ('Harbour Residence Bang Na', 'Harbour Land PLC', 'Bang Na, Bangkok', 2600000, '1, 2 bed', '26 - 55 sqm', ['New Condo: 2027'], '5 mins from BTS Bang Na', 'Starter condo near the expressway'),
        PJ('Orchid Sathorn', 'Orchid Estates PLC', 'Sathorn, Bangkok', 9800000, '2, 3 bed', '70 - 140 sqm', ['New Condo: 2030', 'Luxury'], '2 mins from BTS Chong Nonsi', 'Riverside luxury'),
      ],
      agents: [A('Somchai Prasert', 'Sample Realty Co., Ltd.', 4.8, 26, 88, 'Agent ID ••••12'), A('Nattaya Boon', 'Harbour Estate', 4.7, 14, 52, 'Agent ID ••••47'), A('Daniel Wright', 'Siam Expat Homes', 4.9, 33, 120, 'Agent ID ••••09'), A('Kanya Chai', 'Orchid Property', 4.6, 8, 31, 'Agent ID ••••63')],
      lenders: [LD('Bank A (sample)', 'Bank', 'MRR - 1.0% for 3 yrs', 'Then floating, 30-year maximum', '30 years', '90% LTV'), LD('Government housing bank (sample)', 'State bank', '2.99% for 3 yrs', 'Low-income scheme options', '30 years', '100% LTV'), LD('Bank B (sample)', 'Bank', 'Fixed 3.0% yr 1', 'Salary account discount', '30 years', '90% LTV')],
    },
    VN: {
      areas: ['Thu Duc', 'District 7', 'Nam Tu Liem', 'Cau Giay', 'Hai Chau', 'Binh Thanh'],
      suggest: [['Thu Duc', 'Area · Ho Chi Minh City'], ['Vinhomes Sample Park', 'Project'], ['Metro Line 1 Thu Duc', 'Metro station'], ['Thu Duc Street', 'Street']],
      sale: [
        L('apt', 'Sample Park Residence, Thu Duc', 'Thu Duc City, Ho Chi Minh City', 2, 2, 68, 3200000000, 'Pink book', '', 'Corner unit, handed over, bank loan supported', 0, 'Verified'),
        L('apt', 'Harbour Heights, District 7', 'District 7, Ho Chi Minh City', 3, 2, 92, 5400000000, 'Pink book', '', 'Park view, full furniture', 1),
        L('house', 'Townhouse, Cau Giay', 'Cau Giay, Hanoi', 4, 4, 55, 12800000000, 'Pink book', '', 'Alley wide enough for a car', 2),
        L('apt', 'Orchid Tower, Nam Tu Liem', 'Nam Tu Liem, Hanoi', 2, 1, 59, 2900000000, 'Contract of sale', '', 'Off-plan phase 2, schedule of payments', 3, 'Developer Listing'),
      ],
      rent: [
        L('apt', 'Sample Park Residence, Thu Duc', 'Thu Duc City, Ho Chi Minh City', 2, 2, 68, 14000000, '', '', 'Furnished, monthly rent', 0, 'Verified'),
        L('apt', 'Harbour Heights, District 7', 'District 7, Ho Chi Minh City', 3, 2, 92, 22000000, '', '', 'Near international school', 1),
        L('apt', 'Orchid Tower, Nam Tu Liem', 'Nam Tu Liem, Hanoi', 2, 1, 59, 10000000, '', '', 'Brand-new, move in now', 3),
      ],
      projects: [
        PJ('Sample Park Residence', 'Sample Land JSC', 'Thu Duc City, Ho Chi Minh City', 2800000000, '1, 2, 3 bed', '45 - 95 m²', ['Opening: 2027', 'Apartment'], '', 'A green township near Metro Line 1'),
        PJ('Orchid Tower', 'Orchid Group', 'Nam Tu Liem, Hanoi', 2600000000, '2, 3 bed', '56 - 98 m²', ['Opening: 2028', 'Apartment'], '', 'Schedule payment and bank package'),
        PJ('Harbour Heights', 'Harbour Land', 'District 7, Ho Chi Minh City', 4900000000, '2, 3, 4 bed', '70 - 140 m²', ['Opening: 2027', 'Apartment'], '', 'Riverfront living'),
      ],
      agents: [A('Nguyen Minh Anh', 'Sample Land Broker', 4.8, 31, 74, 'Broker • Verified'), A('Tran Quoc Bao', 'Harbour Realty VN', 4.7, 19, 52, 'Broker • Verified'), A('Le Thu Ha', 'Orchid Estate', 4.9, 44, 109, 'Broker • Verified'), A('Pham Duc Long', 'Saigon Homes', 4.5, 12, 33, 'Broker')],
      lenders: [LD('Bank A (sample)', 'Bank', '7.5% promo yr 1', 'Then reference rate + margin', '25 years', '70% LTV'), LD('Bank B (sample)', 'Bank', '6.9% fixed 18 months', 'Interest grace period offered', '25 years', '70% LTV'), LD('Developer package (sample)', 'Developer', '0% for 12 months', 'Developer pays interest during the promo', '20 years', '70% LTV')],
    },
    ID: {
      areas: ['Tangerang Selatan', 'Bekasi', 'Jakarta Selatan', 'Depok', 'Bandung', 'Surabaya'],
      suggest: [['Tangerang Selatan', 'Area · Banten'], ['BSD City', 'Area'], ['Cluster Sample BSD', 'Project'], ['Jalan Sample', 'Street']],
      sale: [
        L('house', 'Cluster Sample BSD', 'BSD City, Tangerang Selatan', 3, 2, 90, 1250000000, 'SHM', '', 'Subsidised-rate promo for first home buyers', 0, 'Verified'),
        L('apt', 'Apartemen Sample Kuningan', 'Jakarta Selatan', 2, 1, 55, 1450000000, 'SHMSRS', '', 'Near MRT, full furniture', 1),
        L('house', 'Rumah Sample Bekasi', 'Bekasi, Jawa Barat', 2, 1, 60, 560000000, 'SHM', '', 'Ready to occupy, KPR-friendly', 2),
      ],
      rent: [
        L('apt', 'Apartemen Sample Kuningan', 'Jakarta Selatan', 2, 1, 55, 9500000, '', '', 'Per month, minimum 12 months', 1, 'Verified'),
        L('house', 'Rumah Sample Bekasi', 'Bekasi, Jawa Barat', 2, 1, 60, 3500000, '', '', 'Per month, family home', 2),
      ],
      projects: [
        PJ('Cluster Sample BSD', 'Sample Property Tbk', 'BSD City, Tangerang Selatan', 1100000000, '2, 3 bed', '60 - 110 m²', ['Launch: 2027', 'Landed'], '', 'Planned township homes'),
        PJ('Harbour Residences Depok', 'Harbour Land Tbk', 'Depok, Jawa Barat', 620000000, '2, 3 bed', '45 - 80 m²', ['Launch: 2027', 'Landed'], '', 'Near the toll road and station'),
        PJ('Orchid Tower Kuningan', 'Orchid Group', 'Jakarta Selatan', 1650000000, '1, 2 bed', '35 - 70 m²', ['Launch: 2028', 'Apartment'], '', 'Transit-linked apartments'),
      ],
      agents: [A('Rina Wulandari', 'Sample Properti', 4.8, 22, 61, 'Agent • Verified'), A('Budi Santoso', 'Harbour Realty ID', 4.6, 13, 38, 'Agent • Verified'), A('Maya Putri', 'Orchid Estate', 4.9, 31, 90, 'Agent • Verified'), A('Agus Pratama', 'Nusantara Homes', 4.5, 9, 27, 'Agent')],
      lenders: [LD('Subsidised-rate programme (FLPP, sample)', 'Government-linked', '5% fixed', 'For eligible low-income first-home buyers', '20 years', '99% LTV'), LD('Bank A KPR (sample)', 'Bank', '7.0% fixed 3 yrs', 'Then floating', '20 years', '85% LTV'), LD('Bank B KPR (sample)', 'Bank', '6.8% fixed 2 yrs', 'Early-repayment fee applies', '25 years', '85% LTV')],
    },
  };

  const MAP = { 'pg-sg': 'SG', 'ip-my': 'MY', 'pg-my': 'MY', 'dd-th': 'TH', 'bds-vn': 'VN', 'loan-id': 'ID', 'agentnet-sg': 'SG', 'agentnet-my': 'MY', 'agentnet-th': 'TH', 'agentnet-vn': 'VN' };
  P.demoFor = (brandId) => P.DEMO[MAP[brandId] || 'SG'];
  P.rentLabel = (b) => (b.cur === '₫' ? '/ month' : '/ mo');

  // Format a listing price for a card (sale: full amount; rent: per month).
  P.listPrice = (b, it, mode) => {
    if (mode === 'rent') return `${P.price(it.price, b)} ${P.rentLabel(b)}`;
    return P.price(it.price, b);
  };
  P.listUnit = (b, it, mode) => {
    if (mode === 'rent') return '';
    const per = it.price / it.size;
    if (b.cur === '₫') return `${P.num(per / 1e6, 1)} million ₫ / m²`;
    if (b.cur === 'Rp') return `Rp ${P.num(per / 1e6, 1)} million / m²`;
    return `${b.cur} ${P.num(per, b.cur === 'S$' ? 2 : 0)} ${b.cur === 'S$' || b.cur === 'RM' ? 'psf' : '/ sqm'}`;
  };
  P.sizeLabel = (b, it) => `${P.num(it.size)} ${b.area}`;
})(typeof self !== 'undefined' ? self : this);
