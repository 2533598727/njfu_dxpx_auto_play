// ==UserScript==
// @name         NJFU 党课速通
// @namespace    https://dxpx.njfu.edu.cn
// @version      2.0
// @description  自动播放视频 + AI 答题
// @match        https://dxpx.njfu.edu.cn/*
// @grant        GM_xmlhttpRequest
// @grant        GM_setValue
// @grant        GM_getValue
// @run-at       document-end
// ==/UserScript==

(function() {
  'use strict';

  // ===================== 浮动状态面板 =====================
  let panel = null;
  function showPanel(msg) {
    if (!panel) {
      panel = document.createElement('div');
      panel.style.cssText = 'position:fixed;top:10px;right:10px;z-index:99999;'
        + 'background:#1a1a1a;color:#0f0;padding:10px 16px;border-radius:6px;'
        + 'font:13px monospace;max-width:350px;line-height:1.6;box-shadow:0 4px 12px rgba(0,0,0,.5);';
      document.body.appendChild(panel);
    }
    panel.textContent = '[NJFU] ' + msg;
  }
  function log(msg) {
    console.log('[NJFU]', msg);
    showPanel(msg);
  }

  // ===================== 配置 =====================
  const STAGE = (new URLSearchParams(location.search)).get('stg') || '405';
  const LLM_KEY = 'YOUR_DEEPSEEK_API_KEY';  // 替换为你的 API Key

  // ===================== 页面判断 =====================
  const PATH = location.pathname;
  const IS_LOGIN  = PATH.includes('/user/login');
  const IS_LESSON = PATH === '/jjfz/lesson';
  const IS_COURSE = PATH === '/jjfz/lesson/video';
  const IS_PLAY   = PATH === '/jjfz/play';
  const IS_EXAM   = PATH.includes('/jjfz/lesson/exam');

  // ===================== 登录 =====================
  function autoLogin() {
    let user, pwd;
    for (let s of ['input[name=username]','input[type=text]','input[placeholder*=账号]','input[placeholder*=用户名]','input[placeholder*=学号]']) {
      user = document.querySelector(s); if (user) break;
    }
    for (let s of ['input[name=password]','input[type=password]']) {
      pwd = document.querySelector(s); if (pwd) break;
    }
    if (!user || !pwd) { log('未找到登录表单'); return; }
    user.value = 'YOUR_USERNAME';   // 替换为你的账号
    user.dispatchEvent(new Event('input', {bubbles:true}));
    pwd.value = 'YOUR_PASSWORD';   // 替换为你的密码
    pwd.dispatchEvent(new Event('input', {bubbles:true}));
    log('已填写账密');
    setTimeout(() => {
      let btn = document.querySelector('button[type=submit],.login_btn,input[type=submit]');
      if (btn) { btn.click(); log('已点登录'); }
    }, 600);
  }

  // ===================== 课程列表 =====================
  function processLesson() {
    let btns = document.querySelectorAll('div.lesson_center_a a.study');
    log('课程列表: ' + btns.length + ' 门');

    for (let i = 0; i < btns.length; i++) {
      let li = btns[i].closest('li');
      if (!li) continue;

      let required = 0, done = 0;
      li.querySelectorAll('.lesson_center_dl dd').forEach(dd => {
        let t = dd.textContent;
        let m = t.match(/(\d+)/);
        let n = m ? parseInt(m[1]) : 0;
        if (t.indexOf('必读课件') !== -1 && t.indexOf('已完成') === -1) required = n;
        if (t.indexOf('已完成必读课件') !== -1) done = n;
      });

      // 视频还没完成，进入学习
      if (required > 0 && done < required) {
        log('课程 ' + (i+1) + ': 进入学习');
        btns[i].click();
        return;
      }

      log('课程 ' + (i+1) + ': 跳过（required=' + required + ' done=' + done + ')');
    }
    log('全部课程处理完毕，可手动进入考试');
  }

  // ===================== 课程详情 =====================
  function processCourse() {
    log('进入课程详情');
    let reqTab = document.querySelector('a[href*="required=1"]');
    // 只在需要时才点必修（避免多余导航导致 setTimeout 丢失）
    if (reqTab && !reqTab.classList.contains('lesson1_a_cut')) {
      reqTab.click();
      log('已点必修，等待跳转...');
      return; // 页面会跳转，脚本在新页重启
    }

    setTimeout(findAndPlayVideo, 2000);
  }

  function findAndPlayVideo() {
    let items = document.querySelectorAll('.lesson1_lists li');
    for (let item of items) {
      if (!item.querySelector('.r_read')) continue;
      if (item.querySelector('.lesson_pass')) continue;
      let links = item.querySelectorAll('a[href*="/jjfz/play"][href*="r_id"]');
      if (links.length > 0) {
        log('进入视频: ' + links[0].textContent.trim().slice(0, 30));
        location.href = links[0].href;
        return;
      }
    }
    log('无未完成视频，回列表');
    location.href = '/jjfz/lesson?stg=' + STAGE;
  }

  // ===================== 播放页 =====================
  function processPlay() {
    log('播放页');

    // 先检查 sidebar：如果当前视频已完成，跳到下一个
    let lis = document.querySelectorAll('.video_lists ul li');
    if (lis.length > 0) {
      let curDone = true;
      for (let li of lis) {
        let a = li.querySelector('a[href*="/jjfz/play"]');
        if (a && a.style.color !== 'red') {
          // 有未完成的视频
          if (a.href === location.href || a.href === location.origin + location.pathname + location.search) {
            curDone = false; // 当前正在播放的就是这个
          }
        }
      }
      // 找第一个未完成的
      for (let li of lis) {
        let a = li.querySelector('a[href*="/jjfz/play"]');
        if (a && a.style.color !== 'red') {
          if (a.href !== location.href && a.href !== location.origin + location.pathname + location.search) {
            log('跳下一个未完成视频');
            location.href = a.href;
            return;
          }
          break; // 当前视频就是未完成的，继续播放
        }
      }
      // 全部完成
      let allDone = true;
      for (let li of lis) {
        let a = li.querySelector('a[href*="/jjfz/play"]');
        if (a && a.style.color !== 'red') allDone = false;
      }
      if (allDone && lis.length > 0) {
        log('全部完成，回课程页');
        let back = document.querySelector('a.video_goback');
        if (back) { location.href = back.href; return; }
      }
    }

    setTimeout(() => {
      // 处理初始弹窗
      let text = getDlg();
      if (text) {
        if (text.indexOf('继续观看') !== -1) {
          let b = document.querySelector('a.public_cancel');
          if (b) { b.click(); log('续播'); }
        } else if (text.indexOf('完整观看') !== -1 || text.indexOf('您需要') !== -1) {
          let b = document.querySelector('a.public_submit');
          if (b) { b.click(); log('首次观看'); }
        }
      }

      // 确保播放
      let v = document.getElementById('video');
      if (v && v.paused) {
        try { v.play(); } catch(e) {}
        log('开始播放');
      }

      // 监控循环
      let lastTime = '';
      let stall = 0;
      setInterval(() => {
        let dlg = getDlg();
        if (dlg) {
          if (dlg.indexOf('已暂停') !== -1 || dlg.indexOf('继续学习') !== -1) {
            let b = document.querySelector('a.public_submit');
            if (b) { b.click(); log('5分钟暂停 → 继续'); }
            let v2 = document.getElementById('video');
            if (v2) { try { v2.play(); } catch(e) {} }
            stall = 0;
            return;
          }
          if (dlg.indexOf('播放完毕') !== -1) {
            log('播放完毕');
            let b = document.querySelector('a.public_submit');
            if (b) { b.click(); }
            return;
          }
        }

        let v2 = document.getElementById('video');
        if (!v2) return;
        if (v2.ended) {
          log('ended');
          return;
        }
        if (v2.paused) {
          stall++;
          if (stall > 3) {
            log('暂停中，恢复...');
            try { v2.play(); } catch(e) {}
            stall = 0;
          }
        } else {
          stall = 0;
          let m = Math.floor(v2.currentTime/60);
          let s = Math.floor(v2.currentTime%60);
          let cur = String(m).padStart(2,'0') + ':' + String(s).padStart(2,'0');
          let dur = v2.duration ? ('/' + String(Math.floor(v2.duration/60)).padStart(2,'0') + ':' + String(Math.floor(v2.duration%60)).padStart(2,'0')) : '';
          if (cur !== lastTime) {
            log('进度: ' + cur + dur);
            lastTime = cur;
          }
        }
      }, 2000);
    }, 3000);
  }

  function getDlg() {
    let el = document.querySelector('.public_cont1');
    return el ? el.textContent : '';
  }

  // ===================== 考试 =====================
  function processExam() {
    log('考试页，开始自动答题...');
    setTimeout(async () => {
      let qids = [];
      document.querySelectorAll('.exam_num_lists li[id]').forEach(el => qids.push(el.id));
      if (qids.length === 0) { log('未找到题目'); return; }
      log('共 ' + qids.length + ' 题');

      let xsrf = (document.querySelector('input[name=_xsrf]') || {}).value || '';
      let lid = (new URLSearchParams(location.search)).get('lesson_id') || '';

      for (let i = 0; i < qids.length; i++) {
        // 加载题目
        let html = await fetch('/jjfz/lesson/exam/get_question?i=' + (i+1) + '&lesson_id=' + lid + '&stg=' + STAGE)
          .then(r => r.text()).catch(() => '');
        if (!html) continue;

        // 解析
        let div = document.createElement('div');
        div.innerHTML = html;
        let h2 = div.querySelector('.exam_h2');
        if (!h2) continue;
        let q = {
          text: h2.textContent.trim(),
          type: (div.querySelector('.answer_list_box') || div.querySelector('.answer_mul')) ? 'multi' : 'single',
          options: []
        };
        div.querySelectorAll('ul li').forEach(li => {
          let inp = li.querySelector('input');
          if (inp) q.options.push({value: inp.value, label: li.textContent.trim()});
        });
        log('[' + (i+1) + '/' + qids.length + '] ' + q.text.slice(0,40) + '...');

        // LLM
        let labels = 'ABCDEF';
        let opts = q.options.map((o,j) => labels[j] + '. ' + o.label).join('\n');
        let prompt = (q.type === 'multi'
          ? '多选题。只输出正确选项的字母组合（如 ABC），不要任何解释。\n\n'
          : '单选题。只输出一个字母（如 A），不要任何解释。\n\n'
        ) + '题目：' + q.text + '\n\n选项：\n' + opts;

        let llmResp = await callLLM(prompt);
        log('  LLM: ' + llmResp);

        // 解析答案
        let letters = (llmResp.toUpperCase().match(/[A-F]/g) || ['A']);
        let answer;
        if (q.type === 'multi') {
          answer = letters.map(l => {
            let idx = l.charCodeAt(0) - 65;
            return q.options[idx] ? q.options[idx].value : q.options[0].value;
          }).join('|');
        } else {
          let idx = letters[0].charCodeAt(0) - 65;
          answer = q.options[idx] ? q.options[idx].value : q.options[0].value;
        }

        // 提交
        let body = new URLSearchParams({
          stg: STAGE, i: i+1, lesson_id: lid,
          qid: qids[i], answer: answer, _xsrf: xsrf
        });
        await fetch('/jjfz/lesson/exam/answer?i=' + (i+1), {method:'POST', body});
        log('  已提交: ' + answer);
        await sleep(500);
      }

      // 交卷
      log('交卷中...');
      let body = new URLSearchParams({stg: STAGE, lesson_id: lid, _xsrf: xsrf});
      await fetch('/jjfz/lesson/exam/submit', {method:'POST', body});
      log('交卷完成');
    }, 3000);
  }

  function callLLM(prompt) {
    return new Promise(resolve => {
      GM_xmlhttpRequest({
        method: 'POST',
        url: 'https://api.deepseek.com/v1/chat/completions',
        headers: {
          'Authorization': 'Bearer ' + LLM_KEY,
          'Content-Type': 'application/json',
        },
        data: JSON.stringify({
          model: 'deepseek-chat',
          messages: [{role:'user', content: prompt}],
          temperature: 0.1, max_tokens: 256,
        }),
        onload: r => {
          try {
            resolve(JSON.parse(r.responseText).choices[0].message.content.trim());
          } catch(e) { resolve('A'); }
        },
        onerror: () => resolve('A'),
      });
    });
  }

  function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

  // ===================== 路由 =====================
  function route() {
    log('页面: ' + PATH);
    if (IS_LOGIN)  { autoLogin(); }
    else if (IS_LESSON) { processLesson(); }
    else if (IS_COURSE) { processCourse(); }
    else if (IS_PLAY)   { processPlay(); }
    else if (IS_EXAM)   { processExam(); }
    else { log('未识别页面: ' + PATH); }
  }

  setTimeout(route, 800);
})();
