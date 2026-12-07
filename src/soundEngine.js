
export function createGlassSoundEngine() {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext
    
    const context = new AudioContextClass()

    const masterGain = context.createGain()
    
    masterGain.gain.value = 0.7
    masterGain.connect(context.destination)

    let enabled = true
    

    const buffers = {
        button: null, movement: null, tap: null
    }

    const soundFiles = {
        button: 'buttonclick.wav',
        movement: 'click.wav',
        tap: 'tap.wav',
    }

    const volumes = {
        button: 0.7, movement: 0.5, tap: 0.8
    }

    const loadingSounds = Promise.all(
        Object.entries(soundFiles).map(async ([name, file]) => {
            try {
                const response = await fetch(`/sounds/${file}`)
                if (!response.ok) {
                    throw new Error(`Could not load ${file}`)

                }

                const audioData =  await response.arrayBuffer()
                buffers[name] = await context.decodeAudioData(audioData)
            } catch (error) {
                console.error(`Error loading ${file}:`, error)
            }
        })
    )

    function playSound(name, x=0.5) {
        if(!enabled || !buffers[name]) return
        const source = context.createBufferSource()
        const gain = context.createGain()

        const panner = context.createStereoPanner()
        source.buffer = buffers[name]
        gain.gain.value = volumes[name]
        panner.pan.value = Math.max(
            -1, 
            Math.min(1, x * 2 - 1)
        )

        source.connect(gain)
        gain.connect(panner)
        panner.connect(masterGain)
        source.start()
    }

    const movementThreshold = 0.10
    let lastX = 0.5

    return {
        async setEnabled(value) {
            enabled = value
            if (enabled) {
                await context.resume()
                await loadingSounds
                
            }
        }, 

        playButtonClick() {
            playSound('button', 0.5)
            
        },

        playTap() {
            playSound('tap', lastX)
        },

        update(x,y, speed, resizing = false, directionChanged = false) {
            if (!enabled) return
            lastX = x 
            

            if (resizing) return

            if (speed > movementThreshold && directionChanged) {
                playSound('movement', x)
            }
        }, 

        dispose() {
            enabled = false
            context.close()
        }
    }

}