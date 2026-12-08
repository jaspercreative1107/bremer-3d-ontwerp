/* ==========================================================================
   RAL-kleuren die bij kozijnen, zijwangen en boeidelen veel voorkomen.

   De hexwaarden zijn een schermbenadering: een RAL-kleur is gedefinieerd op een
   kleurkaart, niet in RGB. Goed genoeg om op de tekening te laten zien welke kant
   het op gaat, niet om een kleur op te beoordelen. Het veld accepteert ook codes
   en namen die hier niet staan (bijvoorbeeld een houtlookfolie); die krijgen
   alleen geen kleurvlakje.
   ========================================================================== */
(function (root) {
  'use strict';

  var RAL = {
    '9001': ['Crèmewit', '#EFEBDC'],
    '9010': ['Zuiver wit', '#F4F2EA'],
    '9016': ['Verkeerswit', '#F4F6F4'],
    '1015': ['Licht ivoor', '#E6D2B5'],
    '7035': ['Lichtgrijs', '#CBD0CC'],
    '7038': ['Agaatgrijs', '#B5B8B1'],
    '7039': ['Kwartsgrijs', '#6B695F'],
    '7012': ['Bazaltgrijs', '#575D5E'],
    '7015': ['Leigrijs', '#51565C'],
    '7024': ['Grafietgrijs', '#474A50'],
    '7016': ['Antracietgrijs', '#383E42'],
    '7021': ['Zwartgrijs', '#2F3234'],
    '9011': ['Grafietzwart', '#27292B'],
    '9005': ['Gitzwart', '#0E0E10'],
    '6009': ['Dennengroen', '#27352A'],
    '6005': ['Mosgroen', '#114232'],
    '5011': ['Staalblauw', '#1A2B3C'],
    '3005': ['Wijnrood', '#59191F'],
    '8014': ['Sepiabruin', '#4E3B31']
  };

  // "ral 7016", "7016", "RAL7016 antraciet" -> "7016"
  function code(invoer) {
    var m = String(invoer || '').match(/\d{4}/);
    return m ? m[0] : null;
  }

  function hex(invoer) {
    var c = code(invoer);
    return c && RAL[c] ? RAL[c][1] : null;
  }

  function naam(invoer) {
    var c = code(invoer);
    return c && RAL[c] ? 'RAL ' + c + ' ' + RAL[c][0].toLowerCase() : (invoer || '');
  }

  root.Ral = { lijst: RAL, code: code, hex: hex, naam: naam };
})(this);
