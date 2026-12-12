// Production React handlers in the existing temporary Chrome fixture; no supplier calls.
export async function auditThinkingUI({host, check, wait, waitFor, flushSync, posts, settle, remount}) {
  const q = selector => host.querySelector(selector), all = selector => [...host.querySelectorAll(selector)];
  const until = async (predicate, message, timeout = 4000) => {
    const result = await waitFor(predicate, timeout);
    if (!result) throw Error(`等待超时：${message}`);
    return result;
  };
  const click = node => { if (!node) throw Error('缺少要点击的控件'); flushSync(() => node.click()); };
  const area = () => q('.vig-composer .vig-input'), toggle = () => q('[data-image-thinking]');
  const send = () => q('[data-force-generate]'), count = () => posts.filter(p => p.path === '/generate').length;
  const body = () => posts.filter(p => p.path === '/generate').at(-1)?.body;
  const text = value => flushSync(() => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(area(), value);
    area().dispatchEvent(new Event('input',{bubbles:true}));
  });
  const select = (node, value) => flushSync(() => {
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(node, value);
    node.dispatchEvent(new Event('change',{bubbles:true}));
  });
  const pressed = () => toggle()?.getAttribute('aria-pressed');
  const history = (prompt, label) => all('.vig-turn.is-user').find(n => n.textContent.includes(prompt))?.nextElementSibling?.querySelector(`button[aria-label="${label}"]`);
  const swap = async id => { click(q(`[data-conv="${id}"]`)); await until(()=>q(`[data-conv="${id}"]`)?.getAttribute('aria-current') === 'true',id); };
  const submit = async (prompt, key=false) => {
    const before=count(); if (prompt != null) text(prompt);
    if (key) flushSync(() => area().dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true})));
    else click(send());
    await until(()=>count()===before+1,'收到一次生成请求');
    return body();
  };
  try {
    const helper='fixture-vision-chat', model='gpt-image-2.5-c', remote='pv_grok';
    const editImageProvider = async () => {
      const card = await until(() => all('.vig-prov').find(n => n.querySelector('.vig-prov-name')?.textContent.includes('GPT')), '查找生图供应商');
      click([...card.querySelectorAll('button')].find(n=>n.textContent==='编辑'));
      return until(()=>q('[data-provider-thinking-model]'),'思考模型下拉');
    };
    await until(()=>toggle() && q('[data-conv="conv_old"]'),'工作台加载');
    check('思考开关默认关，按钮有名称和清晰状态',pressed()==='false' && toggle().textContent.includes('思考') && !!toggle().getAttribute('aria-label'));
    const clear=await submit('不启用思考的文生图');
    check('关闭时只提交原生图请求，不携带思考标志',!Object.hasOwn(clear,'thinking') && clear.prompt==='不启用思考的文生图' && clear.model===model);
    const before=count(); click(toggle());
    await until(()=>q('.vig-prov-acts'),'跳转供应商管理');
    check('缺配置时点开关前往供应商管理，不发送',count()===before);
    const picker=await editImageProvider();
    const options=[...picker.options].map(option=>option.value).filter(Boolean).map(value=>JSON.parse(value));
    const namedOptions = [...picker.options].filter(option=>option.text.startsWith(helper)).map(option=>option.text);
    check('按供应商分组列出可用对话模型，保留同名选项并排除停用或图片视频模型', options.some(([id,m])=>id==='' && m===helper) && options.some(([id,m])=>id===remote && m===helper) &&
      options.every(([id,m])=>['',remote].includes(id) && ![model,'omni-flash','disabled-vision-chat','offline-vision-chat'].includes(m)) && namedOptions.includes(`${helper} · GPT`) && namedOptions.includes(`${helper} · grok`),JSON.stringify(options));
    select(picker,JSON.stringify([remote,helper])); click(q('[data-provider-save]'));
    await until(()=>!q('[data-provider-editor]'),'供应商保存完成');
    const saved=posts.filter(p=>p.path==='/providers').at(-1)?.body;
    check('独立保存思考模型，不修改现有图片模型目录',saved?.thinkingModel===helper && saved.thinkingProviderId===remote && saved.id==='pv_gpt' && saved.models.includes(model) && count()===before);
    click(q('[data-page="chat"]')); click(toggle());
    check('开启后只显示模型名短标签，完整说明在 title，操作本身不生图',pressed()==='true' && q('[data-thinking-model]')?.textContent===helper && q('[data-thinking-model]')?.title.includes(`grok · ${helper}`) && q('[data-thinking-model]')?.title.includes('参考图') && count()===before);
    await swap('conv_old'); check('另一会话默认关闭思考',pressed()==='false');
    await swap('conv_default'); check('回到原会话恢复思考偏好',pressed()==='true');
    await until(()=>history('Thinking reference fixture','编辑提示词（填回输入框）'),'历史参考图');
    click(history('Thinking reference fixture','编辑提示词（填回输入框）'));
    await until(()=>all('.vig-composer .vig-ref').length===2,'两个附件');
    host.style.width='375px'; await wait(110); text('保留参考图主体并加强侧光');
    const bounds=host.getBoundingClientRect(), controls=[toggle(),send()];
    const hits=controls.map(node=>{ const r=node.getBoundingClientRect(), hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2); return {inside:r.left>=bounds.left-1 && r.right<=bounds.right+1, sized:r.width>=24 && r.height>=24, hit:node.contains(hit), cover:hit?.className, y:r.top}; });
    const composer=q('.vig-composer');
    check('375px 思考与生成可见可点，输入区无横向溢出',hits.every(r=>r.inside&&r.sized&&r.hit) && composer.scrollWidth<=composer.clientWidth+1, JSON.stringify({hits,width:composer.clientWidth,scrollWidth:composer.scrollWidth}));
    const sent=await submit(null,true);
    check('开启后 Enter 仍只发一个 /generate，锁定当前图片模型、参考图顺序和供应商',sent.thinking===true && sent.thinkingProviderId===remote && sent.thinkingModel===helper && sent.model===model && sent.providerId==='pv_gpt' && sent.userText==='保留参考图主体并加强侧光' && sent.mode==='edit' && !Object.hasOwn(sent,'image') && sent.images?.length===2 && sent.images.every((v,i)=>v===sent.referenceUrls[i]) && sent.images[0].endsWith('up_1.png') && sent.images[1].endsWith('up_2.png'),JSON.stringify(sent));
    await until(()=>q('[data-thinking-running]'),'显示分析状态');
    const thinkingCard=q('[data-thinking-running]'), cancelButton=q('[data-thinking-cancel]');
    check('思考状态使用统一信息卡：图标与动效、主状态、参考说明、模型标签、独立取消',thinkingCard?.classList.contains('vig-thinking-card')&&thinkingCard.querySelector('.vig-thinking-mark svg.vig-ic')&&thinkingCard.querySelector('.vig-thinking-orbit')&&thinkingCard.querySelectorAll('.vig-thinking-dots i').length===3&&thinkingCard.querySelector('.vig-thinking-title')?.textContent==='思考中'&&thinkingCard.querySelector('.vig-thinking-detail')?.textContent.includes('参考图')&&thinkingCard.querySelector('.vig-thinking-model')?.textContent===`grok · ${helper}`&&thinkingCard.getAttribute('role')==='status'&&cancelButton?.textContent==='取消'&&cancelButton.getAttribute('aria-label').includes(helper));
    const animateCSS=ui.CSS;check('思考微动效使用主题色，遵从prefers-reduced-motion且焦点明确',animateCSS.includes('.vig-thinking-orbit')&&animateCSS.includes('var(--vig-accent)')&&animateCSS.includes('prefers-reduced-motion:reduce')&&animateCSS.includes('.vig-thinking-cancel:focus-visible'));
    host.style.width='320px';await wait(100);
    const compactCard=q('[data-thinking-running]'),compactCancel=q('[data-thinking-cancel]'),compactBounds=host.getBoundingClientRect(),cardBounds=compactCard.getBoundingClientRect(),cancelBounds=compactCancel.getBoundingClientRect();
    check('320px状态卡模型与取消信息均未溢出且取消真实可命中',compactCard.scrollWidth<=compactCard.clientWidth+1&&cardBounds.left>=compactBounds.left-1&&cardBounds.right<=compactBounds.right+1&&cancelBounds.width>=24&&cancelBounds.left>=compactBounds.left-1&&cancelBounds.right<=compactBounds.right+1&&compactCancel.contains(document.elementFromPoint(cancelBounds.left+cancelBounds.width/2,cancelBounds.top+cancelBounds.height/2)),JSON.stringify({host:compactBounds.width,card:[cardBounds.width,compactCard.scrollWidth],cancel:[cancelBounds.left,cancelBounds.right],hit:compactCancel.contains(document.elementFromPoint(cancelBounds.left+cancelBounds.width/2,cancelBounds.top+cancelBounds.height/2))}));
    host.style.width='375px';await wait(60);
    check('任务显示模型、正在思考和取消入口，并保留原用户消息',q('[data-thinking-running]').textContent.includes(helper) && !!q('[data-thinking-cancel]') && !!history('保留参考图主体并加强侧光','编辑提示词（填回输入框）'));
    await swap('conv_old'); text('B 未提交草稿'); settle('succeeded','从左前方打柔和侧光，保留参考图主体。');
    await wait(180);
    check('切会话后结果不会覆盖另一会话草稿，也不会额外发送',area().value==='B 未提交草稿' && !q('[data-thinking-plan]') && count()===before+1);
    await swap('conv_default');
    const detail=await until(()=>q('[data-thinking-plan]'),'最终图像提示词');
    click(detail.querySelector('summary'));
    check('最终提示词可展开，同时保留原词、思考与生图模型',detail.open && detail.textContent.includes('从左前方') && detail.textContent.includes(helper) && q('.vig-thread').textContent.includes(model) && !!history('保留参考图主体并加强侧光','重试'));
    click(history('保留参考图主体并加强侧光','重试')); await until(()=>count()===before+2,'已整理任务重试');
    check('思考成功的历史重试复用实际入图提示词，不再调用辅助模型',!Object.hasOwn(body(),'thinking') && body().prompt.includes('从左前方') && body().userText==='保留参考图主体并加强侧光' && body().providerId==='pv_gpt');
    await submit('思考应当失败并留原词'); settle('failed');
    await until(()=>q('.vig-fail')?.textContent.includes('未提交生图') || all('.vig-fail').some(n=>n.textContent.includes('未提交生图')),'思考失败卡');
    const beforeRetry=count(); await wait(80);
    check('分析失败显示未提交生图，保留原词且无静默重发',count()===beforeRetry && !!history('思考应当失败并留原词','编辑提示词（填回输入框）'));
    click(q('[data-page="providers"]'));
    const replacement=await editImageProvider();
    check('重新打开配置还原已保存的外部模型选择', replacement.value===JSON.stringify([remote,helper]));
    select(replacement,JSON.stringify(['',helper])); click(q('[data-provider-save]'));
    await until(()=>!q('[data-provider-editor]'),'保存替代思考模型');
    click(q('[data-page="chat"]'));
    await until(()=>history('思考应当失败并留原词','重试'),'历史任务回到界面');
    click(history('思考应当失败并留原词','重试')); await until(()=>count()===beforeRetry+1,'手动重试思考');
    check('思考 503 后手动重试采用新的思考供应商与原生图模型、提示词',body().thinking===true && body().thinkingProviderId==='pv_gpt' && body().thinkingModel===helper && body().providerId==='pv_gpt' && body().model===model && body().prompt==='思考应当失败并留原词');
    const pending=await until(()=>all('[data-thinking-cancel]').at(-1),'取消思考'); click(pending);
    await until(()=>posts.some(p=>p.path==='/job/cancel'),'取消请求');
    check('取消正在思考的任务不补发图片',count()===beforeRetry+1);
    await submit('本地参数拒绝'); await until(()=>area().value==='本地参数拒绝','明确拒绝后恢复草稿');
    check('思考请求未入队时恢复原草稿，不触发重发',area().value==='本地参数拒绝' && count()===beforeRetry+2);
    const tools=q('[data-tools-toggle]'); if(tools.getAttribute('aria-expanded')!=='true')click(tools);
    const modelPick=async id=>{
      click(q('.vig-tools-pop .vig-pick'));
      click(all('.vig-pop-item').find(n=>n.querySelector('.vig-pop-item-text')?.textContent===id));
      await until(()=>q('.vig-tools-pop .vig-pick-text')?.textContent===id,'选择模型 '+id);
    };
    await modelPick('omni-flash'); await until(()=>!toggle(),'视频隐藏思考');
    const video = await submit('视频仍使用原流程');
    check('视频不显示或发送思考，仍用视频模型',!toggle()&&!Object.hasOwn(video,'thinking')&&video.model==='omni-flash');
    await modelPick(model); await until(()=>pressed()==='true','切回图片恢复思考');
    check('视频选择不清除会话的图片思考偏好',pressed()==='true');
    text('用 JSON 切换这一轮的生图供应商');
    click(q('[data-json-body]'));
    const jsonEditor = await until(()=>q('[data-json-editor]'),'打开 JSON 参数');
    const edited = {...JSON.parse(jsonEditor.value), model, providerId:'pv_other_image', thinkingProviderId:'wrong', thinkingModel:'wrong'};
    flushSync(()=>{
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(jsonEditor,JSON.stringify(edited));
      jsonEditor.dispatchEvent(new Event('input',{bubbles:true}));
    });
    click(q('[data-json-apply]'));
    await until(()=>!q('[data-json-editor]'),'应用生图来源覆盖');
    const visibleReceiver = q('[data-thinking-model]')?.title || '';
    click(q('[data-json-body]'));
    const reopened = await until(()=>q('[data-json-editor]'),'查看有效思考来源');
    const preview = JSON.parse(reopened.value);
    click(q('[data-json-apply]'));
    await until(()=>!q('[data-json-editor]'),'返回输入区');
    let rerouted;
    try { rerouted = await submit(); }
    catch (error) {
      throw Error(`${error.message}\n${JSON.stringify({visibleReceiver, preview, draft:area()?.value, disabled:send()?.disabled, feedback:q('.vig-toasts')?.textContent})}`);
    }
    const sourcesAgree = [preview,rerouted].every(item=>item.providerId==='pv_other_image' && item.thinkingProviderId===remote && item.thinkingModel===helper);
    check('JSON 覆盖生图供应商时，输入区、JSON 预览与发送的思考数据接收方一致', visibleReceiver.includes(`grok · ${helper}`) && sourcesAgree);
    settle('succeeded','测试供应商覆盖的最终提示词。');
    await remount(false);
    await until(()=>toggle() && (q('[data-thinking-model]')?.title || '').includes('重启 DSH'),'旧宿主提示及保留的开启状态');
    text('旧宿主不能偷偷绕过思考'); const oldCount=count(); click(send()); await wait(130);
    check('旧宿主开着思考时阻止提交且保留草稿',pressed()==='true' && count()===oldCount && area().value==='旧宿主不能偷偷绕过思考');
    click(toggle()); const legacy=await submit();
    check('手动关闭后旧宿主仍可直接生图，浏览器不调用独立聊天端点',!Object.hasOwn(legacy,'thinking') && legacy.prompt==='旧宿主不能偷偷绕过思考' && !posts.some(p=>p.path.startsWith('/chat/')||p.path==='/think'));
  } catch (error) { check('多模态思考真实组件交互未抛异常',false,error.stack || String(error)); }
}
