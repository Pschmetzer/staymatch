// Stadtseiten: jede Viertel-Rangliste als Text mit Link teilen (I-336). Ohne JavaScript gibt es die Knöpfe nicht.
// Geteilt wird nur, was auf der Seite steht; es geht nichts an StayMatch.
(function () {
  var main = document.getElementById('inhalt'), canonical = document.querySelector('link[rel="canonical"]');
  if (!main || !canonical) return;
  var de = document.documentElement.lang !== 'en', city = document.body.getAttribute('data-city');
  var T = de ? { share: 'Rangliste teilen', label: 'Rangliste teilen: ', head: 'Beste Viertel in ', copied: 'Kopiert. Jetzt in den Chat oder Post einfügen.', manual: 'Kopieren nicht möglich. Markiere den Text und kopiere ihn selbst.', data: 'Daten: © OpenStreetMap-Mitwirkende (ODbL)' }
    : { share: 'Share ranking', label: 'Share ranking: ', head: 'Best neighborhoods in ', copied: 'Copied. Paste it into your chat or post.', manual: 'Copying failed. Select the text and copy it yourself.', data: 'Data: © OpenStreetMap contributors (ODbL)' };
  Array.prototype.forEach.call(main.querySelectorAll('section[id] > ol'), function (ol) {
    var section = ol.parentNode, h2 = section.querySelector('h2');
    var rows = Array.prototype.map.call(ol.children, function (li, i) {
      var name = li.querySelector('b'), pts = li.querySelector('.pts');
      return name && pts ? (i + 1) + '. ' + name.textContent + ' (' + pts.textContent.split(' · ')[0] + ')' : null;
    }).filter(Boolean);
    if (!h2 || !rows.length) return; // z. B. „So wurde gerechnet“: keine Rangliste
    var title = section.id === 'gruppen' ? h2.textContent : T.head + city + ': ' + h2.textContent;
    var url = canonical.href + '#' + section.id;
    var box = document.createElement('p'), btn = document.createElement('button'), msg = document.createElement('span');
    btn.type = 'button'; btn.className = 'cta alt'; btn.textContent = T.share; btn.setAttribute('aria-label', T.label + h2.textContent);
    btn.style.font = 'inherit'; btn.style.cursor = 'pointer';
    msg.setAttribute('role', 'status'); msg.style.display = 'block';
    function manual(text) {
      msg.textContent = T.manual;
      var area = box.querySelector('textarea') || box.appendChild(document.createElement('textarea'));
      area.readOnly = true; area.rows = 8; area.style.width = '100%'; area.setAttribute('aria-label', T.label + h2.textContent);
      area.value = text; area.select();
    }
    btn.addEventListener('click', function () {
      var body = [title].concat(rows).concat([T.data]).join('\n'), full = body + '\n' + url;
      msg.textContent = '';
      if (navigator.share) {
        navigator.share({ title: title, text: body, url: url }).catch(function (e) { if (!e || e.name !== 'AbortError') manual(full); });
        return;
      }
      if (!navigator.clipboard) return manual(full);
      navigator.clipboard.writeText(full).then(function () { msg.textContent = T.copied; }, function () { manual(full); });
    });
    box.appendChild(btn); box.appendChild(msg);
    section.insertBefore(box, ol.nextSibling);
  });
})();
