function remap(value, inMin, inMax, outMin, outMax) {
    return (value - inMin) * (outMax - outMin) / (inMax - inMin) + outMin;
}

const file = document.getElementById("file"); // file uploader
const audio = document.getElementById("audio"); // you play audio through this
const canvas = document.getElementById("canvas"); // the tag we draw our visualizer to
const ctx = canvas.getContext("2d"); // allows us to draw to the canvas
const queueSel = document.getElementById("queueSel");
const threshold = document.getElementById("threshold");

let queue = [];
let queueNames = [];
let nowplay = "";

file.onchange = () => { // makes the function run whenever you upload a file
    if (!file.files.length) return; // only run if a file was selected

    audio.src = URL.createObjectURL(file.files[0]); // turn your audio into usable data for your script
    nowplay = file.files[0].name;
};

queueSel.onchange = () => {
    if (!queueSel.files.length) return;
    queue.push(URL.createObjectURL(queueSel.files[0]));
    queueNames.push(queueSel.files[0].name);
    sync_queueT();
}
let audioCtx; // lets us interact with the browser's audio
let analyzer; // the audio analyzer!
let data; // frequency data
let last_sum = 0;
let volatility = 0.5;
let smoothVolatility = 0.5;

audio.onplay = () => { // upon playing the song
    sync_vol();
    sync_thresh();
    document.getElementById("nowplaying").innerText = `Now playing: ${nowplay}`
    if (!audioCtx) { // make sure everything is only initialized once
        audioCtx = new AudioContext(); // if the browser-audio connection doesn't exist, create it!

        const source = audioCtx.createMediaElementSource(audio); // audio source
        analyzer = audioCtx.createAnalyser();

        source.connect(analyzer); // connect analyzer to the audio 
        analyzer.connect(audioCtx.destination); // send to your speakers

        analyzer.smoothingTimeConstant = 0.5;
        analyzer.fftSize = 128; // scary fast fourier transform, the math that lets this happen

        data = new Uint8Array(analyzer.frequencyBinCount); // array of frequencies!

        draw();
    }

    audioCtx.resume();
};
function draw() { // define a function called 'draw'
    analyzer.getByteFrequencyData(data);

    ctx.clearRect(0, 0, canvas.width, canvas.height); // clear any other rectangles

    const barWidth = canvas.width / data.length; // define a bar width
    let sum = 0;

    for (let i = 0; i < data.length; i++) { // loop through all frequencies in our data
        const height = data[i];

        ctx.fillStyle = `hsl(${i / data.length * 360 + 5}, 80%, 60%)`;
        ctx.fillRect(
            i * barWidth + 5,
            canvas.height - height - 5,
            barWidth,
            height
        ); // create one bar!
        if (height > 1) {
            ctx.strokeStyle = `rgba(255, 248, 0, ${Math.max(0, Math.min(1, (1 - volatility) ** 4))})`;
            ctx.lineWidth = 3;
            ctx.strokeRect(
                i * barWidth + 5,
                canvas.height - height - 5,
                barWidth,
                height + 2
            );
        }
        sum += height * (i / analyzer.frequencyBinCount);
    }
    sum = (sum / analyzer.frequencyBinCount) * 7.84615;
    volatility = Math.min(Math.abs(sum - last_sum) / 60, 1);
    smoothVolatility += (volatility - smoothVolatility) / 10
    ctx.save();
    ctx.beginPath();

    ctx.strokeStyle = ctx.fillStyle = 
        `rgba(255, 248, 0, ${Math.max(0, Math.min(1, (1 - volatility) ** 4))})`;

    ctx.lineWidth = 4;
    ctx.roundRect(0, 0, canvas.width, canvas.height, 20);
    ctx.stroke();
    ctx.clip();

    ctx.beginPath();
    ctx.fillRect(0, 0, smoothVolatility * 800, barWidth);
    ctx.restore();
    last_sum = sum;
    document.body.style.backgroundColor = `hsl(0, 0%, ${remap(sum, 0, 255, 0, 30)}%)`;
    if (volatility > (threshold.value / 100)) {
        document.body.style.backgroundColor = "white";
    }
    requestAnimationFrame(draw);
}

audio.addEventListener("ended", () => {
    if (!queue.length) return;
    const prevURL = audio.src;
    audio.src = queue.shift();
    nowplay = queueNames[0];
    queueNames.shift();
    URL.revokeObjectURL(prevURL);
    sync_queueT();
    audio.play();
    
})

audio.addEventListener("volumechange", async () => {
    await cookieStore.set({
        name: "volume",
        value: `${audio.volume}`,
        expires: Date.now() + 7 * 24 * 60 * 60 * 1000
    });
});

threshold.addEventListener("input", () => {
    document.getElementById("value").innerText = `${threshold.value}`
})

threshold.addEventListener("change", async () => {
    await cookieStore.set({
        name: "thresh",
        value: `${threshold.value}`,
        expires: Date.now() + 7 * 24 * 60 * 60 * 1000
    });
})

window.addEventListener("load", sync_vol);
window.addEventListener("load", sync_thresh);

async function sync_vol() {
    const vol = await cookieStore.get("volume");
    if (vol) {
        audio.volume = parseFloat(vol.value);
    }
}

async function sync_thresh() {
    const thresh = await cookieStore.get("thresh");
    threshold.value = thresh.value;
    document.getElementById("value").innerText = `${threshold.value}`
}

function sync_queueT() {
    const queueT = document.getElementById("queueT");
    queueT.innerHTML = "Queue:<br>";
    for (const item of queueNames) {
        queueT.innerHTML += `${item}<br>`;
    }
}