// ==UserScript==
// @name         NJFU 党课速通
// @namespace    https://dxpx.njfu.edu.cn
// @version      2.2
// @description  自动播放视频 + AI 答题
// @match        https://dxpx.njfu.edu.cn/*
// @grant        GM_xmlhttpRequest
// @grant        GM_setValue
// @grant        GM_getValue
// @run-at       document-idle
// ==/UserScript==

(function() {
  'use strict';

  // ===================== 立即创建浮动面板 =====================
  const panel = document.createElement('div');
  panel.id = 'njfu-helper-panel';
  panel.style.cssText = 'position:fixed;top:10px;right:10px;z-index:99999;'
    + 'background:#1a1a1a;color:#0f0;padding:10px 16px;border-radius:6px;'
    + 'font:13px monospace;max-width:400px;line-height:1.6;'
    + 'box-shadow:0 4px 12px rgba(0,0,0,.5);white-space:pre-wrap;word-break:break-all;';
  panel.textContent = '[NJFU] 脚本已注入，等待路由...';
  if (document.body) {
    document.body.appendChild(panel);
  } else {
    window.addEventListener('DOMContentLoaded', () => { document.body.appendChild(panel); });
  }

  function log(msg) {
    console.log('[NJFU]', msg);
    if (panel) panel.textContent = '[NJFU] ' + msg;
  }

  // ===================== 配置 =====================
  const STAGE = (new URLSearchParams(location.search)).get('stg') || '405';
  const LLM_KEY = 'sk-你的key';  // ⚠️ 必须替换为你的 DeepSeek API Key，否则所有题都选 A

  // ===================== 页面判断 =====================
  const PATH = location.pathname;
  const IS_LOGIN     = PATH.includes('/user/login');
  const IS_LESSON    = PATH === '/jjfz/lesson';
  const IS_COURSE    = PATH === '/jjfz/lesson/video';
  const IS_PLAY      = PATH === '/jjfz/play';
  const IS_LESSON_EXAM = PATH.includes('/jjfz/lesson/exam');
  const IS_EXAM_CENTER = PATH.includes('/jjfz/exam_center');

  log('就绪 | PATH=' + PATH + ' | stg=' + STAGE);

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
    user.value = '2450801430';
    user.dispatchEvent(new Event('input', {bubbles:true}));
    pwd.value = 'Ab2533598727*';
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
      if (required > 0 && done < required) {
        log('课程 ' + (i+1) + ': 进入学习');
        btns[i].click();
        return;
      }
      log('课程 ' + (i+1) + ': 跳过（required=' + required + ' done=' + done + ')');
    }
    log('全部课程处理完毕');
  }

  // ===================== 课程详情 =====================
  function processCourse() {
    log('进入课程详情');
    let reqTab = document.querySelector('a[href*="required=1"]');
    if (reqTab && !reqTab.classList.contains('lesson1_a_cut')) {
      reqTab.click();
      log('已点必修，等待跳转...');
      return;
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
    let lis = document.querySelectorAll('.video_lists ul li');
    if (lis.length > 0) {
      for (let li of lis) {
        let a = li.querySelector('a[href*="/jjfz/play"]');
        if (a && a.style.color !== 'red') {
          if (a.href !== location.href && a.href !== location.origin + location.pathname + location.search) {
            log('跳下一个未完成视频');
            location.href = a.href;
            return;
          }
          break;
        }
      }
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
      let v = document.getElementById('video');
      if (v && v.paused) {
        try { v.play(); } catch(e) {}
        log('开始播放');
      }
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
        if (v2.ended) { log('ended'); return; }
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

  // ===================== 课程考试 =====================
  function processLessonExam() {
    log('课程考试，自动答题...');
    setTimeout(async () => {
      let qids = [];
      document.querySelectorAll('.exam_num_lists li[id]').forEach(el => qids.push(el.id));
      if (qids.length === 0) { log('未找到题目'); return; }
      log('共 ' + qids.length + ' 题');
      let xsrf = (document.querySelector('input[name=_xsrf]') || {}).value || '';
      let lid = (new URLSearchParams(location.search)).get('lesson_id') || '';
      for (let i = 0; i < qids.length; i++) {
        let html = await fetch('/jjfz/lesson/exam/get_question?i=' + (i+1) + '&lesson_id=' + lid + '&stg=' + STAGE)
          .then(r => r.text()).catch(() => '');
        if (!html) continue;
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
        let labels = 'ABCDEF';
        let opts = q.options.map((o,j) => labels[j] + '. ' + o.label).join('\n');
        let prompt = (q.type === 'multi'
          ? '多选题。只输出正确选项的字母组合（如 ABC），不要任何解释。\n\n'
          : '单选题。只输出一个字母（如 A），不要任何解释。\n\n'
        ) + '题目：' + q.text + '\n\n选项：\n' + opts;
        let llmResp = await callLLM(prompt);
        log('  LLM: ' + llmResp);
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
        let body = new URLSearchParams({stg: STAGE, i: i+1, lesson_id: lid, qid: qids[i], answer: answer, _xsrf: xsrf});
        await fetch('/jjfz/lesson/exam/answer?i=' + (i+1), {method:'POST', body});
        log('  已提交: ' + answer);
        await sleep(500);
      }
      log('交卷中...');
      let body = new URLSearchParams({stg: STAGE, lesson_id: lid, _xsrf: xsrf});
      await fetch('/jjfz/lesson/exam/submit', {method:'POST', body});
      log('交卷完成');
    }, 3000);
  }

  // ===================== 考试中心（综合测试）核心改造 =====================
  async function processExamCenter() {
    log('考试中心模式，开始收集题目信息...');

    // ---- 第一步：从答题卡读取题号与题型 ----
    let qids = [];
    let qTypes = {};  // qid -> single|multi|judge|fill

    document.querySelectorAll('.exam_num_lists h5').forEach(h5 => {
      let typeText = h5.textContent.trim();
      let ul = h5.nextElementSibling;
      if (!ul || !ul.classList.contains('exam_ul')) return;
      ul.querySelectorAll('li[id]').forEach(li => {
        let qid = li.id;
        qids.push(qid);
        if (typeText === '单选题')      qTypes[qid] = 'single';
        else if (typeText === '多选题') qTypes[qid] = 'multi';
        else if (typeText === '判断题') qTypes[qid] = 'judge';
        else if (typeText === '填空题') qTypes[qid] = 'fill';
      });
    });

    if (qids.length === 0) {
      log('错误：未从答题卡找到任何题目，停止');
      return;
    }
    log('题目总数: ' + qids.length + '（单选/多选/判断/填空均有）');

    let xsrf = (document.querySelector('input[name=_xsrf]') || {}).value || '';
    if (!xsrf) { log('警告：未找到 _xsrf token'); }

    // ---- 第二步：逐题请求、LLM 判定、提交 ----
    let okCount = 0;
    let failCount = 0;

    for (let i = 0; i < qids.length; i++) {
      let qid = qids[i];
      let qType = qTypes[qid];
      let curIndex = i + 1;  // 接口 index 从 1 开始

      // 拉取题目 HTML
      let html;
      try {
        html = await fetch('/jjfz/exam_center/get_question?stg=' + STAGE + '&i=' + curIndex)
          .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); });
      } catch (e) {
        log('[' + curIndex + '] 题目拉取失败: ' + e.message);
        failCount++;
        continue;
      }

      if (!html) { log('[' + curIndex + '] 返回空内容'); failCount++; continue; }

      let div = document.createElement('div');
      div.innerHTML = html;
      let h2 = div.querySelector('.exam_h2');
      if (!h2) { log('[' + curIndex + '] 无 exam_h2'); failCount++; continue; }

      let qText = h2.textContent.trim();
      let answer = '';

      try {
        // ---- 根据题型解析选项并调用 LLM ----
        if (qType === 'single' || qType === 'judge') {
          // 单选 / 判断：从 .answer_list 取 radio
          let options = [];
          div.querySelectorAll('.answer_list ul[qindex] li').forEach(li => {
            let inp = li.querySelector('input[type=radio]');
            if (inp) options.push({value: inp.value, label: li.textContent.trim()});
          });
          if (options.length === 0) { log('[' + curIndex + '] 无选项'); failCount++; continue; }

          let labels = 'ABCDEFGH';
          let opts = options.map((o, j) => labels[j] + '. ' + o.label).join('\n');
          let prompt = '单选题。只输出一个字母（如 A），不要任何解释。\n\n题目：' + qText + '\n\n选项：\n' + opts;

          let llmResp = await callLLM(prompt);
          let letter = (llmResp.toUpperCase().match(/[A-H]/) || ['A'])[0];
          let idx = letter.charCodeAt(0) - 65;
          answer = options[idx] ? options[idx].value : options[0].value;

        } else if (qType === 'multi') {
          // 多选：从 .answer_list_box 或 .answer_mul 取 checkbox
          let options = [];
          div.querySelectorAll('.answer_list_box ul[qindex] li, .answer_mul ul[qindex] li').forEach(li => {
            let inp = li.querySelector('input[type=checkbox]');
            if (inp) options.push({value: inp.value, label: li.textContent.trim()});
          });
          if (options.length === 0) { log('[' + curIndex + '] 无选项'); failCount++; continue; }

          let labels = 'ABCDEFGH';
          let opts = options.map((o, j) => labels[j] + '. ' + o.label).join('\n');
          let prompt = '多选题。只输出正确选项的字母组合（如 ABC），不要任何解释。\n\n题目：' + qText + '\n\n选项：\n' + opts;

          let llmResp = await callLLM(prompt);
          let letters = (llmResp.toUpperCase().match(/[A-H]/g) || ['A']);
          answer = letters.map(l => {
            let idx = l.charCodeAt(0) - 65;
            return options[idx] ? options[idx].value : options[0].value;
          }).join('|');

        } else if (qType === 'fill') {
          // 填空：直接让 LLM 输出答案文本
          let prompt = '填空题。请根据题目直接输出答案，答案要简短精炼（通常是一个词或短语），不要任何解释。\n\n题目：' + qText;
          let llmResp = await callLLM(prompt);
          answer = llmResp.trim().replace(/,/g, '，').replace(/\s*/g, '');
        }

        if (!answer) { log('[' + curIndex + '] 答案为空'); failCount++; continue; }

      } catch (e) {
        log('[' + curIndex + '] LLM 调用异常: ' + e.message);
        failCount++;
        continue;
      }

      // 提交答案到服务器
      let submitOk = false;
      try {
        let params = new URLSearchParams({ stg: STAGE, i: curIndex, qid: qid, answer: answer, _xsrf: xsrf });
        let resp = await fetch('/jjfz/exam_center/answer?i=' + curIndex, { method: 'POST', body: params })
          .then(r => r.json()).catch(() => null);
        if (resp && resp.code === 1) {
          submitOk = true;
          okCount++;
          // 同步更新页面答题卡样式
          let cardLi = document.getElementById(qid);
          if (cardLi) { cardLi.classList.add('done'); cardLi.classList.remove('hong'); }
        } else {
          log('[' + curIndex + '] 服务器拒绝: ' + (resp ? resp.message : '网络错误'));
        }
      } catch (e) {
        log('[' + curIndex + '] 提交异常: ' + e.message);
      }

      if (submitOk) {
        log('[' + curIndex + '/' + qids.length + '] ✓ ' + qType + ' | ' + qText.slice(0, 25) + '…  →  ' + answer);
      } else {
        failCount++;
      }

      await sleep(600 + Math.random() * 400);  // 600-1000ms 随机间隔，避免请求过于密集
    }

    log('答题阶段完成 | 成功: ' + okCount + ' | 失败: ' + failCount);

    // ---- 第三步：交卷 ----
    if (okCount > 0) {
      log('正在提交试卷...');
      try {
        let submitParams = new URLSearchParams({ stg: STAGE, _xsrf: xsrf });
        let submitResp = await fetch('/jjfz/exam_center/submit', { method: 'POST', body: submitParams })
          .then(r => r.json()).catch(() => null);
        if (submitResp && submitResp.code === 1) {
          log('交卷成功！即将跳转结果页');
          setTimeout(() => { location.href = '/jjfz/exam_center/result?stg=' + STAGE; }, 1000);
        } else {
          log('交卷失败: ' + (submitResp ? submitResp.message : '网络错误'));
        }
      } catch (e) {
        log('交卷异常: ' + e.message);
      }
    } else {
      log('没有成功提交任何答案，放弃交卷。可手动操作');
    }
  }

  // ===================== LLM 调用 =====================
  function callLLM(prompt) {
    return new Promise(resolve => {
      GM_xmlhttpRequest({
        method: 'POST',
        url: 'https://api.deepseek.com/v1/chat/completions',
        headers: {
          'Authorization': 'Bearer ' + LLM_KEY,
          'Content-Type': 'application/json',
        },
        timeout: 15000,
        data: JSON.stringify({
          model: 'deepseek-chat',
          messages: [{role:'user', content: prompt}],
          temperature: 0.1, max_tokens: 256,
        }),
        onload: r => {
          try {
            let data = JSON.parse(r.responseText);
            if (data.choices && data.choices[0]) {
              resolve(data.choices[0].message.content.trim());
            } else if (data.error) {
              console.error('[NJFU] LLM API 错误:', data.error);
              log('⚠ LLM API 错误: ' + (data.error.message || JSON.stringify(data.error)).slice(0, 60));
              resolve('A');
            } else {
              console.error('[NJFU] LLM 响应格式异常:', r.responseText.slice(0, 200));
              resolve('A');
            }
          } catch(e) {
            console.error('[NJFU] LLM 解析失败:', e, r.responseText.slice(0, 200));
            resolve('A');
          }
        },
        onerror: (e) => {
          console.error('[NJFU] LLM 网络错误');
          resolve('A');
        },
        ontimeout: () => {
          console.error('[NJFU] LLM 超时');
          resolve('A');
        },
      });
    });
  }

  function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

  // ===================== 路由 =====================
  function route() {
    log('路由: ' + PATH);
    // 检查 API Key 是否已配置
    if ((IS_EXAM_CENTER || IS_LESSON_EXAM) && LLM_KEY === 'sk-你的key') {
      panel.style.color = '#ff4444';
      log('⚠ 未配置 API Key！请在脚本中把 LLM_KEY 替换为 DeepSeek 的 key，否则全部选 A');
      panel.style.color = '#ff4444';
      return;
    }
    try {
      if (IS_LOGIN)          { autoLogin(); }
      else if (IS_LESSON)    { processLesson(); }
      else if (IS_COURSE)    { processCourse(); }
      else if (IS_PLAY)      { processPlay(); }
      else if (IS_LESSON_EXAM) { processLessonExam(); }
      else if (IS_EXAM_CENTER) { processExamCenter().catch(e => log('答题异常: ' + e.message)); }
      else { log('未识别页面: ' + PATH + ' —— 无自动操作'); }
    } catch (e) {
      log('路由异常: ' + e.message);
      console.error(e);
    }
  }

  // 稍等 DOM 和页面脚本稳定后执行
  setTimeout(route, 1000);
})();
