import 'bootstrap/dist/css/bootstrap.min.css';
import React, { useState, useEffect, useRef } from 'react';
import { Container, Button, Form, Card, Row, Col, Spinner, FloatingLabel } from 'react-bootstrap';
import { FaHeart, FaPaperPlane, FaGoogle, FaCheckDouble, FaCalendarCheck } from 'react-icons/fa';
import Swal from 'sweetalert2';
import { v4 as uuidv4 } from 'uuid';
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, addDoc, query, orderBy, onSnapshot, serverTimestamp, getDocs, where } from 'firebase/firestore';
import { getAuth, GoogleAuthProvider, signInWithPopup } from 'firebase/auth';

// --- CONFIGURACIÓN DE FIREBASE ---
const firebaseConfig = {
  apiKey: import.meta.env.VITE_API_APIKEY,
  authDomain: import.meta.env.VITE_API_AUTHDOMAIN,
  projectId: import.meta.env.VITE_API_PROJECTID,
  storageBucket: import.meta.env.VITE_API_STORAGEBUCKET,
  messagingSenderId: import.meta.env.VITE_API_MESSAGINGSENDERID,
  appId: import.meta.env.VITE_API_APPID
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const auth = getAuth(app);

export default function App() {
  const [user, setUser] = useState(null);
  const [step, setStep] = useState(1); // 1: Login, 2: Propuesta, 3: Form, 4: Chat
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState("");
  
  // Estados para el formulario y memoria
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [appointmentDetails, setAppointmentDetails] = useState(null);

  // Estado para la trampa del botón
  const [trapActive, setTrapActive] = useState(false);
  
  const chatEndRef = useRef(null);

  // Auto-scroll del chat
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, step]);

  // --- LÓGICA DE MEMORIA (Saber si ya llenó el form) ---
  const checkExistingAppointment = async (uid) => {
    try {
      const q = query(collection(db, 'detalles_cita'), where('uid', '==', uid));
      const querySnapshot = await getDocs(q);
      
      if (!querySnapshot.empty) {
        // Ya existe una cita guardada para este usuario
        const data = querySnapshot.docs[0].data();
        setAppointmentDetails(data);
        setStep(4); // Salta directo al chat
      } else {
        // Usuario nuevo, va a la propuesta
        setStep(2);
      }
    } catch (error) {
      console.error("Error buscando cita:", error);
      setStep(2); // Por defecto lo mandamos a la propuesta si hay error
    }
  };

  // --- LOGIN CON GOOGLE ---
  const handleGoogleLogin = async () => {
    const provider = new GoogleAuthProvider();
    try {
      const result = await signInWithPopup(auth, provider);
      const loggedUser = {
        uid: result.user.uid,
        name: result.user.displayName,
        photo: result.user.photoURL
      };
      setUser(loggedUser);
      // Revisamos si ya tiene cita antes de avanzar
      await checkExistingAppointment(loggedUser.uid);
    } catch (error) {
      console.error("Error en login:", error);
    }
  };

  // --- LÓGICA DE LOS BOTONES ---
  const handleSiClick = () => {
    Swal.fire({
      title: 'Buenisimooo! 🎉',
      text: 'Llená estos datos y pasamos al chat.',
      icon: 'success',
      background: '#2b2b2b',
      color: '#ffffff',
      confirmButtonColor: '#00a884'
    }).then(() => setStep(3));
  };

  const handleTalVezClick = () => {
    Swal.fire({
      title: 'Raios casi 🤔',
      text: 'Armemos un posible "SI" jaja',
      icon: 'info',
      background: '#2b2b2b',
      color: '#ffffff',
      confirmButtonColor: '#00a884'
    }).then(() => setStep(3));
  };

  // --- FORMULARIO DE CITA ---
  const submitFormDetails = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    
    const data = new FormData(e.target);
    const newAppointment = {
      lugar: data.get('lugar'),
      dia: data.get('dia'),
      hora: data.get('hora'),
      masSobreMi: data.get('masSobreMi'),
      user: user.name,
      uid: user.uid,
      createdAt: serverTimestamp()
    };

    try {
      await addDoc(collection(db, 'detalles_cita'), newAppointment);
      setAppointmentDetails(newAppointment);
      setStep(4); // Pasa al chat
    } catch (error) {
      console.error("Error al enviar el formulario:", error);
      Swal.fire('Error', 'Hubo un problema al guardar. Intenta de nuevo.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  // --- CHAT EN TIEMPO REAL ---
  useEffect(() => {
    if (step === 4) {
      const q = query(collection(db, 'chat_merienda'), orderBy('createdAt'));
      const unsubscribe = onSnapshot(q, (snapshot) => {
        const msgs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        setMessages(msgs);
      });
      return () => unsubscribe();
    }
  }, [step]);

  const sendMessage = async (e) => {
    e.preventDefault();
    if (!newMessage.trim()) return;
    
    const textToSend = newMessage;
    setNewMessage(""); // Resetea el input al instante
    
    try {
      await addDoc(collection(db, 'chat_merienda'), {
        text: textToSend,
        uid: user.uid,
        name: user.name,
        photo: user.photo,
        createdAt: serverTimestamp(),
        id: uuidv4()
      });
    } catch (error) {
      setNewMessage(textToSend); // Si falla, devuelve el texto
    }
  };

  const formatTime = (timestamp) => {
    if (!timestamp) return "";
    return timestamp.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const chatBubbleOwn = { backgroundColor: '#005c4b', color: '#e9edef', borderRadius: '12px 0 12px 12px' };
  const chatBubbleOther = { backgroundColor: '#202c33', color: '#e9edef', borderRadius: '0 12px 12px 12px' };

  return (
    <Container fluid className="d-flex flex-column justify-content-center align-items-center min-vh-100 py-4" style={{ backgroundColor: '#111b21', fontFamily: 'Segoe UI, Helvetica Neue, sans-serif' }}>
      
      <style>
        {`
          /* Estilos para el Floating Label en modo oscuro */
          .form-floating > .form-control, .form-floating > .form-select {
            background-color: #2a3942 !important;
            border: 1px solid #3b4a54 !important;
            color: #d1d7db !important;
          }
          .form-floating > label { color: #8696a0 !important; }
          .form-control:focus, .form-select:focus {
            box-shadow: 0 0 0 0.15rem rgba(0, 168, 132, 0.25) !important;
            border-color: #00a884 !important;
          }
          .form-control::-webkit-calendar-picker-indicator, .form-control::-webkit-time-picker-indicator {
            filter: invert(1);
          }
          ::-webkit-scrollbar { width: 6px; }
          ::-webkit-scrollbar-track { background: transparent; }
          ::-webkit-scrollbar-thumb { background: #374045; border-radius: 4px; }
        `}
      </style>

      {/* PASO 1: LOGIN */}
      {step === 1 && (
        <Card className="shadow-lg border-0 rounded-4 p-4 text-center w-100" style={{ maxWidth: '400px', backgroundColor: '#202c33' }}>
          <h3 className="mb-4 fw-bold text-white">Acceso VIP {/* <FaHeart className="text-danger" /> */}</h3>
          {/* <p className="mb-4 text-light opacity-75">Inicia sesión para descubrir tu invitación especial.</p> */}
          <Button variant="light" size="lg" className="rounded-pill fw-bold d-flex align-items-center justify-content-center gap-2" onClick={handleGoogleLogin}>
            <FaGoogle className="text-danger" /> Entrar con Google
          </Button>
        </Card>
      )}

      {/* PASO 2: PROPUESTA */}
      {step === 2 && (
        <Card className="shadow-lg border-0 rounded-4 p-5 text-center w-100" style={{ maxWidth: '450px', backgroundColor: '#202c33' }}>
          <h2 className="mb-5 text-white fw-bold">¿Vamos a merendar esta semana? ☕</h2>
          
          {/* CONTENEDOR DE LA TRAMPA */}
          <div 
            className="position-relative w-100 d-flex flex-column" 
            style={{ height: '180px' }} 
            onMouseLeave={() => setTrapActive(false)}
          >
            {/* BOTONES ORIGINALES (Se desvanecen si trapActive es true) */}
            <div className={`w-100 h-100 position-absolute top-0 start-0 d-flex flex-column gap-3 transition-all ${trapActive ? 'opacity-0 z-0' : 'opacity-100 z-1'}`} style={{ transition: 'opacity 0.2s ease' }}>
              <Button onClick={handleSiClick} className="w-100 rounded-pill py-2 fw-bold fs-5 border-0 shadow" style={{ backgroundColor: '#00a884', color: '#111b21', flex: 1 }}>
                ¡SÍ, ME ENCANTARÍA!
              </Button>
              <Button variant="outline-secondary" className="w-100 rounded-pill text-light fw-bold py-2" onClick={handleTalVezClick} style={{ flex: 1 }}>
                Tal vez
              </Button>
              <Button 
                variant="outline-danger" 
                className="w-100 rounded-pill fw-bold py-2" 
                style={{ flex: 1 }}
                onMouseEnter={() => setTrapActive(true)}
                onTouchStart={() => setTrapActive(true)}
              >
                No, gracias
              </Button>
            </div>

            {/* BOTÓN GIGANTE (Aparece ocupando los 3 lugares si trapActive es true) */}
            <div className={`w-100 h-100 position-absolute top-0 start-0 transition-all ${trapActive ? 'opacity-100 z-3' : 'opacity-0 z-n1'}`} style={{ transition: 'opacity 0.2s ease' }}>
              <Button 
                onClick={handleSiClick} 
                className="w-100 h-100 rounded-4 fw-bold border-0 shadow-lg d-flex align-items-center justify-content-center" 
                style={{ backgroundColor: '#00a884', color: '#111b21', fontSize: '1.8rem' }}
              >
                ¡SÍ, ME ENCANTARÍA!
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* PASO 3: FORMULARIO */}
      {step === 3 && (
        <Card className="shadow-lg border-0 rounded-4 p-4 w-100" style={{ maxWidth: '450px', backgroundColor: '#202c33' }}>
          <div className="text-center mb-4">
            <h4 className="fw-bold text-white mb-2">Veamos...</h4>
            <p className="text-light opacity-50 m-0" style={{ fontSize: '0.9rem' }}>Llená esto rápido y pasamos a chatear.</p>
          </div>
          
          <Form onSubmit={submitFormDetails}>
            <FloatingLabel controlId="lugar" label="¿A dónde vamos?" className="mb-3">
              <Form.Select name="lugar" required>
                <option value="">Selecciona una opción...</option>
                <option value="cafeteria">Bar con cafecito</option>
                <option value="cuspide">Cuspide con cafecito</option>
                <option value="parque">Mate en la plaza</option>
                <option value="sorpresa">Prefiero que me sorprendas</option>
              </Form.Select>
            </FloatingLabel>
            
            <Row className="mb-3 g-2">
              <Col xs={7}>
                <FloatingLabel controlId="dia" label="Fecha">
                  <Form.Control type="date" name="dia" required />
                </FloatingLabel>
              </Col>
              <Col xs={5}>
                <FloatingLabel controlId="hora" label="Hora">
                  <Form.Control type="time" name="hora" required />
                </FloatingLabel>
              </Col>
            </Row>

            <FloatingLabel controlId="masSobreMi" label="Más sobre mí... (Opcional)" className="mb-4">
              <Form.Control as="textarea" name="masSobreMi" style={{ height: '80px' }} placeholder="Detalles extra" />
            </FloatingLabel>

            <Button 
              type="submit" 
              className="w-100 fw-bold rounded-pill py-3 border-0 shadow-sm d-flex justify-content-center align-items-center gap-2" 
              style={{ backgroundColor: '#00a884', color: '#111b21', fontSize: '1.1rem' }}
              disabled={isSubmitting}
            >
              {isSubmitting ? <Spinner animation="border" size="sm" /> : 'Confirmar'}
            </Button>
          </Form>
        </Card>
      )}

      {/* PASO 4: CHAT Y RECORDATORIO */}
      {step === 4 && (
        <div className="w-100 d-flex flex-column gap-3" style={{ maxWidth: '500px' }}>
          
          {/* RECORDATORIO DE CITA */}
          {appointmentDetails && (
            <Card className="border-0 rounded-4 shadow-sm text-white" style={{ backgroundColor: '#182229' }}>
              <Card.Body className="d-flex align-items-center gap-3 p-3">
                <div className="rounded-circle d-flex align-items-center justify-content-center" style={{ width: '45px', height: '45px', backgroundColor: 'rgba(0, 168, 132, 0.2)', color: '#00a884' }}>
                  <FaCalendarCheck size={20} />
                </div>
                <div>
                  <h6 className="mb-1 fw-bold text-light">¡Listo agendada!</h6>
                  <small className="opacity-75">
                    El <strong>{appointmentDetails.dia}</strong> a las <strong>{appointmentDetails.hora}</strong>. 
                  </small>
                </div>
              </Card.Body>
            </Card>
          )}

          {/* CHAT TIPO WHATSAPP */}
          <Card className="shadow-lg border-0 rounded-4 d-flex flex-column overflow-hidden" style={{ height: '60vh', backgroundColor: '#0b141a' }}>
            <div className="d-flex align-items-center gap-3 p-3" style={{ backgroundColor: '#202c33' }}>
              <img src={user.photo} alt="profile" className="rounded-circle object-fit-cover" style={{ width: '40px', height: '40px' }} />
              <div className="d-flex flex-column">
                <h6 className="mb-0 fw-bold text-white m-0" style={{fontSize: '1rem'}}>{user.name}</h6>
              </div>
            </div>
            
            <Card.Body className="overflow-auto d-flex flex-column gap-3 p-3 w-100" style={{ backgroundColor: '#0b141a', backgroundImage: 'url("https://user-images.githubusercontent.com/15075759/28719144-86dc0f70-73b1-11e7-911d-60d70fcded21.png")', backgroundSize: 'cover', backgroundBlendMode: 'overlay' }}>
              {messages.map((msg) => {
                const isMe = msg.uid === user.uid;
                return (
                  <div key={msg.id} className={`d-flex align-items-end gap-2 ${isMe ? 'align-self-end' : 'align-self-start'}`} style={{ maxWidth: '85%' }}>
                    {!isMe && <img src={msg.photo} alt="avatar" className="rounded-circle" style={{ width: '28px', height: '28px' }} />}
                    
                    <div className="p-2 px-3 shadow-sm position-relative" style={isMe ? chatBubbleOwn : chatBubbleOther}>
                      {!isMe && <div className="fw-bold text-success mb-1" style={{ fontSize: '0.75rem', lineHeight: '1' }}>{msg.name}</div>}
                      <span className="text-break" style={{ fontSize: '0.95rem', lineHeight: '1.4' }}>{msg.text}</span>
                      
                      <div className="text-end mt-1 d-flex justify-content-end align-items-center gap-1" style={{ fontSize: '0.65rem', opacity: 0.7, minWidth: '50px' }}>
                        {formatTime(msg.createdAt)}
                        {isMe && <FaCheckDouble className="text-info" />}
                      </div>
                    </div>
                  </div>
                );
              })}
              <div ref={chatEndRef} />
            </Card.Body>
            
            <div className="p-3 d-flex gap-2" style={{ backgroundColor: '#202c33' }}>
              <Form onSubmit={sendMessage} className="d-flex gap-2 w-100 m-0">
                <Form.Control
                  type="text"
                  placeholder="Mensaje"
                  value={newMessage}
                  onChange={(e) => setNewMessage(e.target.value)}
                  className="rounded-pill border-0 px-4 py-2 w-100"
                  style={{ backgroundColor: '#a7bbc8', color: '#0d141a', boxShadow: 'none' }}
                />
                <Button type="submit" className="rounded-circle d-flex align-items-center justify-content-center flex-shrink-0 border-0 p-0" style={{ width: '45px', height: '45px', backgroundColor: '#00a884' }}>
                  <FaPaperPlane className="text-dark" style={{ marginLeft: '-2px' }} />
                </Button>
              </Form>
            </div>
          </Card>
        </div>
      )}
    </Container>
  );
}