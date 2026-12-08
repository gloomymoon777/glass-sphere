import { useState, useRef, useEffect } from 'react'
import { createGlassSoundEngine } from './soundEngine'
import './App.css'

import Sphere from "./Sphere"
import HandTracking from './HandTracking'

function App() {
  const videoref = useRef(null)
  const streamref = useRef(null)
  const [cameraOn, setCameraOn] = useState(false)
  const [error, setError] = useState('')
  const [showInfo, setShowInfo] = useState(false)

  const soundRef = useRef(null)
  const [soundOn, setSoundOn] = useState(true)

  const sphereResetRef = useRef(null)

  const handDataRef = useRef({
    detected: false,
    x: 0.5,
    y: 0.5,
    pinchRatio: 1,
    isPinching: false
  })


  async function startCamera() {
    try { 
      setError('')
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: {
          facingMode: 'user',
        }, audio: false
      })

      streamref.current = stream
      const video = videoref.current
      video.srcObject = stream
      await video.play()
      setCameraOn(true)

    } catch (err) {
      console.error(err)
      setError('Error accessing camera: ' + err.message)
    }
  }

  function stopCamera() {
    if (streamref.current) {
      streamref.current.getTracks().forEach(track => track.stop())
      streamref.current = null
    }
    if (videoref.current) { videoref.current.srcObject = null}
    setCameraOn(false)
  }

  useEffect(() => {

    const engine = createGlassSoundEngine()
    soundRef.current = engine
    
    function unlockSound() {
      engine.setEnabled(true).catch(error => {
        console.error('could not enable audio:', error)
      })

      window.removeEventListener('pointerdown', unlockSound)
      window.removeEventListener('keydown', unlockSound)
      window.removeEventListener('touchstart', unlockSound)
      
    }

    window.addEventListener('pointerdown', unlockSound)
    window.addEventListener('keydown', unlockSound)
    window.addEventListener('touchstart', unlockSound)

    return () => {
      window.removeEventListener('pointerdown', unlockSound)
      window.removeEventListener('keydown', unlockSound)
      window.removeEventListener('touchstart', unlockSound)

      if (streamref.current) {
        streamref.current.getTracks().forEach(track => track.stop())
        streamref.current = null
      }

      engine.dispose()
      if (soundRef.current === engine) {
        soundRef.current = null
      }

    


    }

  }, [])


  async function toggleSound() {
  
    const next = !soundOn

    if (next) {
      await soundRef.current.setEnabled(true)
      soundRef.current.playButtonClick()
    } else {
      soundRef.current.playButtonClick()
      await soundRef.current.setEnabled(false)
    } 

    setSoundOn(next)
  }

  return (
    <div className="app">
      <video ref= {videoref}
             className = "camera-feed"
             autoPlay
             muted
             playsInline       
      />

      <div className= "bg-before">
      
      </div>
      
      {cameraOn && <div className="camera-overlay" />}

      <Sphere videoref={videoref} cameraOn={cameraOn} handDataRef={handDataRef} soundRef={soundRef} sphereResetRef={sphereResetRef}/>

      <HandTracking videoref={videoref} cameraOn={cameraOn} handDataRef={handDataRef}  />

      <div className = "interface">
        <h1>- GLASS SPHERE -</h1> 


         <div className = "bar">
          <button className="cameraclick" onClick={() => {
            soundRef.current?.playButtonClick()
            cameraOn ? stopCamera() : startCamera()
          }}>
            {cameraOn ? "turn off camera" : "turn on camera"}
          </button>
          <button className= "information" onClick={() => {
            soundRef.current?.playButtonClick()
            setShowInfo(!showInfo)
          }}>
          {showInfo ? '×' : '?'}
          </button>
          <button className="information" onClick={toggleSound}>{soundOn ? '♬' : '˚⊹'}</button>
          <button className="information" onClick={() =>{
            soundRef.current?.playButtonClick()
            sphereResetRef.current?.()
          }}>⟳</button>
         </div>

         {showInfo && (
          <div  className="info-panel">
            <h2>about</h2>
            <p>this is an interactive glass sphere experiment! move your cursor or turn on the camera for handtracking ˚₊‧꒰ა ♱ ໒꒱ ‧₊˚</p> 
            <p>made with react, mediapipe, threejs, glsl (+ canva design)</p>   
            <p>(inspired by: <a className="link" target="_blank" href="https://www.yi-playground.com/glass-sphere">this project</a>)</p>
            <p className="authorinfo">- isa (starlitfire427[at]gmail[dot]com for suggestions / critique!)</p>
          </div>
         )}
        
        {error && <p className="error">{error}</p>}
        
        
      </div>


      
    </div>
  )

}

export default App
