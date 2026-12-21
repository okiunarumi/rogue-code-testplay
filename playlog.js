/* ROGUE CODE 試遊ログ（HTML版）。戦闘・実行・ランの記録を localStorage に保存する。
   参加者番号は案内ページ（rc_hub_v1）から読む。ゲーム本体は変えず、関数を包むだけ。 */
(function () {
  var K = 'rc_playlog_v1';
  var d;
  function load() {
    try { d = JSON.parse(localStorage.getItem(K)) || {}; } catch (e) { d = {}; }
    d.runs = d.runs || []; d.battles = d.battles || []; d.execs = d.execs || [];
  }
  function save() { try { localStorage.setItem(K, JSON.stringify(d)); } catch (e) {} }
  function pid() { try { return (JSON.parse(localStorage.getItem('rc_hub_v1') || '{}').pid) || ''; } catch (e) { return ''; } }
  function iso() { return new Date().toISOString(); }
  load();

  var run = null, bat = null;
  var TYPES = ['FOR', 'WHILE', 'IF', 'ELSE', 'TRY', 'FUNC', 'SWITCH'];

  function closeBattle(result) {
    if (!bat) return;
    bat.result = result; bat.end = iso();
    bat.duration_sec = Math.round((Date.now() - bat.t0) / 1000);
    bat.hp_end = (typeof G !== 'undefined') ? G.plHp : '';
    bat.turns = (typeof G !== 'undefined') ? G.turn : bat.turns;
    save(); bat = null;
  }

  // ラン開始
  var _sg = startGame;
  startGame = function (tier) {
    if (bat) closeBattle('quit');
    load();
    run = { run_id: 'r' + Date.now(), pid: pid(), char: RUN.char, tier: tier, start: iso(), end: '', outcome: 'abandoned', layers: 0 };
    d.runs.push(run); save();
    return _sg.apply(this, arguments);
  };

  // 戦闘開始
  var _sb = startBattleNode;
  startBattleNode = function (node) {
    if (bat) closeBattle('quit');
    var r = _sb.apply(this, arguments);
    try {
      if (!run) { load(); run = { run_id: 'r' + Date.now(), pid: pid(), char: RUN.char, tier: RUN.tier, start: iso(), end: '', outcome: 'abandoned', layers: 0 }; d.runs.push(run); }
      bat = { battle_id: 'b' + Date.now(), run_id: run.run_id, pid: pid(), start: iso(), end: '', t0: Date.now(), result: 'quit',
        duration_sec: 0, node_type: node.type, layer: node.layer, enemies: (G.enemies || []).map(function (e) { return e.defId || e.id || e.name; }).join('+'),
        turns: 1, executes: 0, target_changed: 0, take_backs: 0, program_len_max: 0, bug_in_program: 0, mem_errors: 0, hp_start: G.plHp, hp_end: G.plHp };
      TYPES.forEach(function (t) { bat['n_' + t.toLowerCase()] = 0; });
      d.battles.push(bat); run.layers = Math.max(run.layers, node.layer); save();
    } catch (e) {}
    return r;
  };

  // Execute（実行の直前にスロットの中身を記録）
  var _oe = onExecute;
  onExecute = async function () {
    try {
      if (bat && !G.executed) {
        var ids = [], bug = 0, len = 0;
        (G.slots || []).forEach(function (c) {
          if (!c) { ids.push(''); return; }
          len++; ids.push(c.id || c.name);
          if (c.injected) bug = 1;
          var t = String(c.type || '').toUpperCase();
          if (TYPES.indexOf(t) >= 0) bat['n_' + t.toLowerCase()]++;
        });
        bat.executes++; bat.program_len_max = Math.max(bat.program_len_max, len); if (bug) bat.bug_in_program = 1;
        d.execs.push({ battle_id: bat.battle_id, pid: pid(), turn: G.turn, program_len: len, bug: bug, slots: ids.join('|') });
        bat.turns = G.turn; save();
      }
    } catch (e) {}
    return _oe.apply(this, arguments);
  };

  // MEM 不足の回数
  var _al = addLog;
  addLog = function (msg) {
    try { if (bat && String(msg).indexOf('MEMが足りません') >= 0) bat.mem_errors++; } catch (e) {}
    return _al.apply(this, arguments);
  };


  // 狙いの変更（チップのクリック）
  var _cc = cycleCardTarget;
  cycleCardTarget = function () { try { if (bat) { bat.target_changed++; save(); } } catch (e) {} return _cc.apply(this, arguments); };
  // 札をスロットから戻した回数（ドラッグ・クリック・BUGの除去）
  var _rc = returnCardFromSlot;
  returnCardFromSlot = function (idx) { try { if (bat && G.slots[idx]) { bat.take_backs++; save(); } } catch (e) {} return _rc.apply(this, arguments); };
  var _dh = onDropHand;
  onDropHand = function () { try { if (bat && drag.card && drag.from === 'slot') { bat.take_backs++; save(); } } catch (e) {} return _dh.apply(this, arguments); };

  // 勝利／敗北
  var _hv = handleVictory;
  handleVictory = function () {
    var fin = false;
    try { var n = RUN._currentNode; fin = n && n.type === 'boss' && n.layer >= MAP_LAYERS; closeBattle('win'); if (fin && run) { run.outcome = 'clear'; run.end = iso(); save(); } } catch (e) {}
    return _hv.apply(this, arguments);
  };
  var _hd = handleDefeat;
  handleDefeat = function () {
    try { closeBattle('lose'); if (run) { run.outcome = 'gameover'; run.end = iso(); save(); } } catch (e) {}
    return _hd.apply(this, arguments);
  };

  // ページを閉じる時
  addEventListener('pagehide', function () { try { if (bat) { bat.duration_sec = Math.round((Date.now() - bat.t0) / 1000); bat.turns = G.turn; bat.hp_end = G.plHp; save(); } } catch (e) {} });
})();
