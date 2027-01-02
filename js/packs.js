/* Pack sizes and coverage for the bucket calculator.
   Copied from the "Amitek_Price_Master_All_Clients" sheet on 02-01-2027.
   When a pack or coverage changes in the sheet, change it here too.
   No prices are kept here, because anyone can open this website.
   sizes: [kg in one pack, sq ft that one pack covers] */
(function () {
  'use strict';
  const sealer = { name: 'Sealer SLR 22', unit: 'pack', sizes: [[5, 810]] };
  const cmp = { name: 'CMP-78 primer (Part B)', unit: 'can', sizes: [[1, 215.69], [5, 1078.43], [20, 4313.73]] };
  const hwr = { name: 'HWR-22 (Part A)', unit: 'can', sizes: [[1, 385.96], [5, 1929.82], [20, 7719.30]] };
  const sds = { name: 'Smart Duo Shield (Grade 1)', unit: 'bucket', sizes: [[1, 12], [5, 60], [20, 240]] };
  const hmc = { name: 'HMC-501', unit: 'bucket', sizes: [[4, 56.38], [20, 281.88]] };
  const est = 'This is an estimate made from the coverage of each single product.';
  const one = (pad, name, part) => ({ pad, name, parts: [part] });

  window.PACKS = [
    { pad: 'designer', name: 'Amitek Heritage Micro Lime 2 mm System',
      parts: [{ name: 'Micro Lime (2 coats)', unit: 'bucket', sizes: [[25, 175]] }, sealer] },
    { pad: 'designer', name: 'Amitek Modified Lime Royal (3-5 mm thickness)',
      parts: [{ name: 'Modified Lime (3 coats)', unit: 'bucket', sizes: [[27, 60]] }, sealer] },
    one('designer', 'Amitek Sealer SLR 22 for Various Systems', sealer),
    { pad: 'designer', name: 'Terrazzino Flooring 1.8 mm Indoor System',
      note: 'The sealer for indoor floors is not in the price sheet yet. Add it separately.',
      parts: [
        { name: 'Primer', unit: 'set', sizes: [[1.95, 105.3]] },
        { name: 'Top coat', unit: 'set', sizes: [[19, 116]], info: '1 set has 2 buckets (10 L and 15 L).' },
        { name: 'UV-resistant PU sealer', unit: 'pack', sizes: [[5, 810]], uv: true }
      ] },
    { pad: 'designer', name: 'Floor Microcement (primer, base coat, top coat, sealer)', waste: 10,
      note: 'For floors only, not for walls.',
      parts: [
        { name: 'Primer', unit: 'pack', sizes: [[5, 322.8]] },
        { name: 'Base coat (2 coats)', unit: 'set', sizes: [[20, 73.2]] },
        { name: 'Top coat (1 coat)', unit: 'set', sizes: [[17, 144.5]] },
        { name: 'PU matt sealer', unit: 'set', sizes: [[5, 322.8]] }
      ] },

    { pad: 'waterproofing', name: 'Terrace and Chajja Dampproof System', note: est, parts: [cmp, hwr, sds] },
    { pad: 'waterproofing', name: 'Bathroom and Balcony Cementitious System', note: est, parts: [cmp, hwr, hmc] },
    { pad: 'waterproofing', name: 'Nano Pore System', note: 'Mix HWR-22, CMP-78 and water in the ratio 1 : 2 : 20.', parts: [hwr, cmp] },
    one('waterproofing', 'HWR-22 (Part A)', hwr),
    one('waterproofing', 'CMP-78 (Part B)', cmp),
    one('waterproofing', 'Smart Duo Shield Dampproof', sds),
    one('waterproofing', 'HMC-501 Cementitious Coating', hmc),
    // Crete Bond goes by cement weight (1%), not by area
    { pad: 'waterproofing', name: 'Crete Bond', dose: 0.01,
      parts: [{ name: 'Crete Bond', unit: 'can', sizes: [[1, 0], [5, 0], [10, 0], [25, 0]] }] },
    one('waterproofing', 'Solvent Base PU 2022', { name: 'Solvent Base PU 2022', unit: 'bucket', sizes: [[20, 93.6]] }),
    one('waterproofing', 'Hybrid Epoxy Primer for PU', { name: 'Hybrid Epoxy Primer', unit: 'bucket', sizes: [[20, 1184]] }),
    one('waterproofing', 'TransShield Pro', { name: 'TransShield Pro', unit: 'bucket', sizes: [[4, 196.08], [10, 490.2], [20, 980.39]] }),
    one('waterproofing', 'Cool Roof Seal', { name: 'Cool Roof Seal', unit: 'bucket', sizes: [[1, 12], [5, 60], [10, 120], [25, 300]] })
  ];
})();
