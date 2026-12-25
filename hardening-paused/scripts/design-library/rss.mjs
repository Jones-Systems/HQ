process.on('exit',()=>console.error('max RSS MB',(process.resourceUsage().maxRSS/1024).toFixed(0)));
