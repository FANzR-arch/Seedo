/*
[INPUT]  ：isOpen, onClose, children
[OUTPUT] ：Animated Modal Component
[POS]    ：UI Kit
[DECISION]：Framer Motion driven modal with backdrop blur and spring scale.
*/
import React from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { MODAL_OVERLAY, MODAL_CONTENT, SPRING_STIFF } from '../../styles/motion';
import { X } from 'lucide-react';

const Modal = ({ isOpen, onClose, title, children, style = {}, showCloseIcon = true }) => {
    if (typeof document === 'undefined') return null;

    return createPortal(
        <AnimatePresence>
            {isOpen && (
                <motion.div
                    key="modal-overlay"
                    variants={MODAL_OVERLAY}
                    transition={{ duration: 0.15 }}
                    initial="initial"
                    animate="animate"
                    exit="exit"
                    style={{
                        position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
                        backgroundColor: 'rgba(0,0,0,0.5)',
                        zIndex: 2000,
                        display: 'flex', alignItems: 'flex-start', justifyContent: 'center',
                        overflowY: 'auto',
                        padding: '40px 20px'
                    }}
                    onClick={onClose}
                >
                    <motion.div
                        key="modal-content"
                        variants={MODAL_CONTENT}
                        transition={{ type: 'tween', duration: 0.15, ease: 'easeOut' }}
                        className="brutalist-card"
                        style={{
                            padding: '24px',
                            minWidth: '320px',
                            maxWidth: '90vw',
                            background: '#fff',
                            position: 'relative',
                            ...style
                        }}
                        onClick={(e) => e.stopPropagation()}
                    >
                        {title ? (
                            <div style={{ marginBottom: '24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <h3 style={{ margin: 0, fontWeight: 800, fontSize: '1.5rem' }}>{title}</h3>
                                {showCloseIcon && (
                                    <button onClick={onClose} style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: 4 }}>
                                        <X size={24} />
                                    </button>
                                )}
                            </div>
                        ) : (
                            showCloseIcon && (
                                <button
                                    onClick={onClose}
                                    style={{
                                        position: 'absolute',
                                        right: 16,
                                        top: 16,
                                        background: 'transparent',
                                        border: 'none',
                                        cursor: 'pointer',
                                        zIndex: 10
                                    }}>
                                    <X size={24} />
                                </button>
                            )
                        )}

                        {children}
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>,
        document.body
    );
};

export default Modal;
