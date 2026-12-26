// Send no account details, tokens, database credentials or history to the model.
export function gemini(key, model = 'gemini-3.1-flash-lite') {
    if (!key) return null;
    let retryAt = 0;
    let active = 0;
    // Local rolling limits cover every provider call from this adapter, including
    // director, recap, moderation and Q&A. Zero is an explicit unlimited override.
    const limit = (name, fallback) => {
        const raw=process.env[name];
        if (raw===undefined || raw.trim()==='') return fallback;
        const n=Number(raw);
        return Number.isSafeInteger(n)&&n>=0?n:fallback;
    };
    const rpm=limit('GEMINI_MAX_RPM',6), rpd=limit('GEMINI_MAX_RPD',100);
    const reserveRpm=rpm?Math.min(rpm,limit('GEMINI_MODERATION_RESERVE_RPM',2)):0;
    const reserveRpd=rpd?Math.min(rpd,limit('GEMINI_MODERATION_RESERVE_RPD',30)):0;
    const attempts=[];

    return async (instruction, data, channel='background') => {
        const now=Date.now();
        while(attempts.length && attempts[0].time<=now-(rpd?86400000:60000)) attempts.shift();
        const moderation=channel==='moderation';
        // Reserve an in-flight slot for chat; the provider-wide 429 cooldown
        // still applies to every caller, because provider quota is common.
        if (now < retryAt || active >= (moderation?4:3)) throw Error('AI busy');
        const minute=attempts.filter(a=>a.time>now-60000);
        if ((rpd && attempts.length>=rpd) || (rpm && minute.length>=rpm))
            throw Error('AI local quota exhausted');
        if (!moderation && ((rpd && attempts.filter(a=>!a.moderation).length>=rpd-reserveRpd) ||
            (rpm && minute.filter(a=>!a.moderation).length>=rpm-reserveRpm)))
            throw Error('AI local quota reserved for moderation');
        // Count actual attempts, even failed/aborted requests, conservatively.
        if (rpm || rpd) attempts.push({time:now,moderation});
        active++;
        try {
            const response = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' +
                encodeURIComponent(model) + ':generateContent', {
                method:'POST', signal:AbortSignal.timeout(5500),
                headers:{'content-type':'application/json','x-goog-api-key':key},
                body:JSON.stringify({
                    systemInstruction:{parts:[{text:instruction}]},
                    contents:[{role:'user',parts:[{text:JSON.stringify(data)}]}],
                    generationConfig:{temperature:0.2}
                })
            });
            if (response.status === 429) retryAt = Date.now()+60000;
            if (!response.ok) throw Error('Gemini HTTP '+response.status);
            const result = await response.json();
            if (result.candidates?.[0]?.finishReason === 'SAFETY') return 'BLOCK';
            const text = result.candidates?.[0]?.content?.parts?.at(-1)?.text;
            if (!text) throw Error('No model response');
            return text.trim();
        } finally { active--; }
    };
}

export {commentary} from './director.js';
