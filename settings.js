/* Settings dialog: GitHub token for syncing favorites and deleting recipes. */
(function () {
  'use strict';
  const S = window.Store;
  const repoName = () => (S.repo ? S.repo.owner + '/' + S.repo.repo : 'owner/recipes');

  function open() {
    let d = document.getElementById('settings');
    if (!d) {
      d = document.createElement('dialog');
      d.id = 'settings';
      d.className = 'settings';
      document.body.appendChild(d);
    }
    const tokenUrl = 'https://github.com/settings/personal-access-tokens/new?name=' + encodeURIComponent('Сайт рецептов') +
      '&description=' + encodeURIComponent('Избранное и удаление рецептов') + '&contents=write' +
      (S.repo ? '&target_name=' + encodeURIComponent(S.repo.owner) : '');
    d.innerHTML = `
      <h3>Синхронизация с GitHub</h3>
      <p>Без ключа избранное хранится только в этом браузере, а «Удалить» прячет рецепт здесь же.
      С ключом избранное общее для всех устройств, а удаление стирает рецепт из репозитория.</p>
      <ol>
        <li><a href="${tokenUrl}" target="_blank" rel="noopener">Создать токен</a> (fine-grained).</li>
        <li>Repository access → Only select repositories → <b>${repoName()}</b>.</li>
        <li>Permissions → Contents → <b>Read and write</b>. Срок можно поставить максимальный.</li>
        <li>Вставить токен ниже. Он хранится только в этом браузере.</li>
      </ol>
      <label>Токен<input id="tok" type="password" autocomplete="off" spellcheck="false" placeholder="github_pat_…" value="${S.token() ? '••••••••' : ''}"></label>
      <label>Репозиторий<input id="rep" type="text" autocomplete="off" spellcheck="false" value="${repoName()}"></label>
      <div class="status" id="st">${S.canWrite() ? 'Ключ сохранён.' : ''}</div>
      <div class="acts">
        ${S.token() ? '<button class="icon-btn" id="forget" type="button">Забыть ключ</button>' : ''}
        ${S.hidden.size ? `<button class="icon-btn" id="unhide" type="button">Вернуть скрытые (${S.hidden.size})</button>` : ''}
        <button class="icon-btn" id="close" type="button">Закрыть</button>
        <button class="btn-p" id="save" type="button">Сохранить</button>
      </div>`;
    const st = d.querySelector('#st');
    d.querySelector('#close').onclick = () => d.close();
    const fg = d.querySelector('#forget');
    if (fg) fg.onclick = () => { S.setToken(''); st.textContent = 'Ключ удалён.'; st.className = 'status'; fg.remove(); };
    const uh = d.querySelector('#unhide');
    if (uh) uh.onclick = () => { S.unhideAll(); uh.remove(); st.textContent = 'Скрытые рецепты снова видны.'; };
    d.querySelector('#save').onclick = async () => {
      const t = d.querySelector('#tok').value.trim();
      const [o, r] = d.querySelector('#rep').value.trim().split('/');
      S.setRepo(o, r);
      if (t && !/^•+$/.test(t)) S.setToken(t);
      if (!S.token()) { st.textContent = 'Ключ не задан.'; st.className = 'status bad'; return; }
      st.textContent = 'Проверяю…'; st.className = 'status';
      try {
        const push = await S.checkToken();
        if (!push) throw new Error('у ключа нет права записи');
        await S.pullFavs();
        st.textContent = 'Готово: избранное синхронизируется, удаление работает.'; st.className = 'status ok';
      } catch (e) {
        st.textContent = 'Не подошёл: ' + (e.status === 401 ? 'GitHub не принял токен (проверьте, что скопирован целиком)' : e.status === 404 ? 'токен не видит репозиторий ' + repoName() + ' (добавьте его в Repository access)' : e.message); st.className = 'status bad';
      }
    };
    d.showModal();
  }
  window.openSettings = open;
})();
