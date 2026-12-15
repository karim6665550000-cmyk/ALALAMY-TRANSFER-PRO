import { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Send, Sparkles, Volume2, Settings2, Bot, Globe2, ShieldCheck } from 'lucide-react';

const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

export default function App() {
  const [messages, setMessages] = useState([{ role: 'assistant', text: 'أهلاً! أنا ألكسا، مساعدتك الذكية. قولي محتاجة إيه؟' }]);
  const [input, setInput] = useState('');
  const [listening, setListening] = useState(false);
  const [provider, setProvider] = useState('auto');
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const recognition = useRef(null);

  useEffect(() => {
    if (!SpeechRecognition) return;
    const r = new SpeechRecognition();
    r.lang = 'ar-EG'; r.continuous = false; r.interimResults = false;
    r.onresult = e => { const transcript = e.results?.[0]?.[0]?.transcript || ''; setInput(transcript); };
    r.onend = () => setListening(false);
    r.onerror = () => setListening(false);
    recognition.current = r;
    return () => { try { r.stop(); } catch {} };
  }, []);

  function speak(text) {
    if (!voiceEnabled || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'ar-EG'; utterance.rate = 1; utterance.pitch = 1.08;
    const voices = window.speechSynthesis.getVoices();
    const egyptian = voices.find(v => v.lang?.toLowerCase() === 'ar-eg');
    const arabic = voices.find(v => v.lang?.toLowerCase().startsWith('ar'));
    if (egyptian || arabic) utterance.voice = egyptian || arabic;
    window.speechSynthesis.speak(utterance);
  }

  function send() {
    const text = input.trim();
    if (!text) return;
    setMessages(m => [...m, { role: 'user', text }]);
    setInput('');
    const reply = 'وصلني كلامك. واجهة ألكسا جاهزة، وربط نماذج الذكاء الاصطناعي يحتاج إعداد خادم آمن وإضافة مفاتيح الخدمات هناك، وليس داخل التطبيق.';
    setMessages(m => [...m, { role: 'assistant', text: reply }]);
    speak(reply);
  }

  function toggleMic() {
    if (!recognition.current) { alert('التعرف على الصوت غير مدعوم في هذا المتصفح. جرّب Chrome مع السماح بالميكروفون.'); return; }
    if (listening) { recognition.current.stop(); setListening(false); }
    else { try { recognition.current.start(); setListening(true); } catch { setListening(false); } }
  }

  return <main className="shell">
    <header className="topbar"><div className="brand"><div className="brandIcon"><Sparkles size={20}/></div><div><b>ALEXA</b><small>مساعدتك الذكية</small></div></div><button className="iconBtn" title="الإعدادات"><Settings2/></button></header>
    <section className="hero">
      <div className="orbWrap"><div className="orb"><div className="orbCore"><Bot size={62}/></div></div><span className="orbitDot dot1"/><span className="orbitDot dot2"/><span className="orbitDot dot3"/></div>
      <div className="status"><span className="pulse"/> متاحة للمساعدة</div>
      <h1>أهلاً، أنا <em>ألكسا</em></h1><p>مساعدتك الصوتية الذكية باللهجة المصرية</p>
      <div className="quick"><span><Volume2 size={15}/> صوت عربي</span><span><Globe2 size={15}/> متعددة المنصات</span><span><ShieldCheck size={15}/> خصوصيتك أولاً</span></div>
    </section>
    <section className="chat">
      <div className="chatHead"><div><b>المحادثة</b><small>ابدأ الكلام مع ألكسا</small></div><span className="online">متصلة محلياً</span></div>
      <div className="messages">{messages.map((m,i)=><div className={'message '+m.role} key={i}><div className="avatar">{m.role==='assistant'?<Sparkles size={16}/>: 'أنت'}</div><div className="bubble">{m.text}</div></div>)}</div>
      <div className="composer"><button className={'mic '+(listening?'recording':'')} onClick={toggleMic} aria-label="تشغيل الميكروفون">{listening?<MicOff/>:<Mic/>}</button><input value={input} onChange={e=>setInput(e.target.value)} onKeyDown={e=>e.key==='Enter'&&send()} placeholder="اكتب رسالتك أو استخدم الميكروفون..." /><button className="send" onClick={send} aria-label="إرسال"><Send size={19}/></button></div>
      <div className="hint">اضغط على الميكروفون واسمح باستخدامه لبدء التحدث</div>
    </section>
    <section className="settings"><div className="settingTitle"><Settings2 size={18}/> إعدادات المساعد</div><label>اختيار نموذج الذكاء الاصطناعي<select value={provider} onChange={e=>setProvider(e.target.value)}><option value="auto">اختيار تلقائي (قريباً)</option><option value="openai">OpenAI ChatGPT</option><option value="anthropic">Anthropic Claude</option><option value="google">Google Gemini</option></select></label><label className="switchRow">الرد الصوتي<input type="checkbox" checked={voiceEnabled} onChange={e=>setVoiceEnabled(e.target.checked)}/></label><p className="notice">ربط النماذج وتنفيذ المهام عبر الإنترنت غير مفعّل بعد. سيتم توصيلها من خلال خادم آمن لحماية مفاتيح API.</p></section>
    <footer>Alexa AI · نسخة تأسيسية قيد التطوير</footer>
  </main>;
}
