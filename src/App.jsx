import { useState, useRef, useEffect } from 'react'
import './App.css'

import Sphere from "./Sphere"
import HandTracking from './HandTracking'

function App() {
  const videoref = useRef(null)
  const streamref = useRef(null)
  const [cameraOn, setCameraOn] = useState(false)
  const [error, setError] = useState('')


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
    return () => {
      if (streamref.current) {
        streamref.current.getTracks().forEach(track => track.stop())
      }
    }

  }, [])

  return (
    <div className="app">
      <video ref= {videoref}
             className = "camera-feed"
             autoPlay
             muted
             playsInline />

      <Sphere videoref={videoref} cameraOn={cameraOn} />

      <HandTracking videoref={videoref} cameraOn={cameraOn} />

      <div className = "interface">
        <h1>GLASS SPHERE</h1>
        
        <button className="cameraclick" onClick={cameraOn ? stopCamera : startCamera}>
          {cameraOn ? "turn off camera" : "turn on camera"}
        </button>

        {error && <p className="error">{error}</p>}

      </div>
    </div>
  )

}

export default App
