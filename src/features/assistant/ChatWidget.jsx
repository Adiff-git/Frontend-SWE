import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import Button from '../../components/Button'
import useAuth from '../../hooks/useAuth'
import {
  formatVndPrice,
  isMockAssistantEnabled,
  MAX_CHAT_HISTORY_MESSAGES,
  MAX_CHAT_MESSAGE_LENGTH,
  sendAssistantMessage,
} from './assistantApi'
import './ChatWidget.css'

const QUICK_PROMPTS = [
  'Laptop lập trình dưới 15 triệu',
  'Tìm sạc nhanh Samsung 45W',
  'Tư vấn tai nghe chống ồn',
]

function getAvailabilityLabel(availability) {
  if (!availability || !availability.status) return null
  if (availability.status === 'IN_STOCK') return 'Còn hàng'
  if (availability.status === 'OUT_OF_STOCK') return 'Hết hàng'
  return availability.status
}

function ChatWidget() {
  const { user, generation } = useAuth()
  const mockMode = isMockAssistantEnabled()

  const [isOpen, setIsOpen] = useState(false)
  const [messages, setMessages] = useState([])
  const [history, setHistory] = useState([])
  const [sessionId, setSessionId] = useState(null)
  const [draft, setDraft] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [failedTurn, setFailedTurn] = useState(null)
  const [isNearBottom, setIsNearBottom] = useState(true)

  const panelId = useId()
  const headingId = useId()
  const inputId = useId()
  const hintId = useId()
  const launcherRef = useRef(null)
  const dialogRef = useRef(null)
  const headingRef = useRef(null)
  const hasOpenedRef = useRef(false)
  const messagesRef = useRef(null)
  const inputRef = useRef(null)
  const pinnedRef = useRef(true)
  const pendingRef = useRef(false)
  const requestRef = useRef(null)
  const nextIdRef = useRef(0)
  const sessionKeyRef = useRef(`${user?.id ?? 'guest'}:${generation}`)

  function scrollToLatest() {
    const container = messagesRef.current
    if (container) container.scrollTop = container.scrollHeight
    pinnedRef.current = true
    setIsNearBottom(true)
  }

  function handleScroll() {
    const container = messagesRef.current
    const nearBottom = container.scrollHeight - container.scrollTop - container.clientHeight < 48
    pinnedRef.current = nearBottom
    setIsNearBottom(nearBottom)
  }

  function resetConversation() {
    requestRef.current?.abort()
    requestRef.current = null
    pendingRef.current = false
    setIsLoading(false)
    setFailedTurn(null)
    setMessages([])
    setHistory([])
    setSessionId(null)
    pinnedRef.current = true
    setIsNearBottom(true)
  }

  useEffect(() => {
    const nextKey = `${user?.id ?? 'guest'}:${generation}`
    if (sessionKeyRef.current !== nextKey) {
      sessionKeyRef.current = nextKey
      resetConversation()
    }
  }, [user?.id, generation])

  async function requestResponse(turn, attempt = 0) {
    pendingRef.current = true
    setIsLoading(true)
    setFailedTurn(null)
    const controller = new AbortController()
    requestRef.current = controller
    const turnHistory = turn.historySnapshot ?? history
    const turnSessionId = turn.sessionIdSnapshot ?? sessionId

    try {
      const result = await sendAssistantMessage(
        {
          message: turn.content,
          sessionId: turnSessionId,
          history: turnHistory,
        },
        { signal: controller.signal, attempt },
      )

      const response = {
        id: ++nextIdRef.current,
        role: 'assistant',
        content: result.answer,
        catalogVerified: result.catalogVerified,
        products: result.products,
      }

      setMessages((previous) => [...previous, response])
      if (result.sessionId) setSessionId(result.sessionId)
      setHistory((previous) => [
        ...previous.slice(-(MAX_CHAT_HISTORY_MESSAGES - 2)),
        { role: 'user', content: turn.content },
        { role: 'assistant', content: result.answer },
      ])
    } catch (error) {
      if (error.name !== 'AbortError') {
        setFailedTurn({
          ...turn,
          attempt,
          errorMessage: error.message || 'Không thể kết nối trợ lý AI. Vui lòng thử lại.',
          historySnapshot: turnHistory,
          sessionIdSnapshot: turnSessionId,
        })
      }
    } finally {
      if (!controller.signal.aborted) {
        pendingRef.current = false
        setIsLoading(false)
        requestRef.current = null
      }
    }
  }

  function submitText(rawText) {
    const content = rawText.trim()
    if (!content || pendingRef.current) return

    const turn = {
      id: ++nextIdRef.current,
      role: 'user',
      content,
      historySnapshot: history,
      sessionIdSnapshot: sessionId,
    }
    pinnedRef.current = true
    setIsNearBottom(true)
    setMessages((previous) => [...previous, turn])
    setDraft('')
    inputRef.current?.focus({ preventScroll: true })
    void requestResponse(turn)
  }

  function submitMessage(event) {
    event.preventDefault()
    submitText(draft)
  }

  function retryResponse() {
    if (!failedTurn || pendingRef.current) return
    scrollToLatest()
    void requestResponse(failedTurn, failedTurn.attempt + 1)
  }

  function handleComposerKeyDown(event) {
    if (
      event.key === 'Enter' &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing &&
      event.keyCode !== 229 &&
      window.matchMedia('(hover: hover) and (pointer: fine)').matches
    ) {
      event.preventDefault()
      if (!event.repeat) submitMessage(event)
    }
  }

  useEffect(() => () => requestRef.current?.abort(), [])

  useEffect(() => {
    if (isOpen && pinnedRef.current && messagesRef.current) {
      messagesRef.current.scrollTop = messagesRef.current.scrollHeight
    }
  }, [isOpen, messages, isLoading, failedTurn])

  function closeWidget() {
    pinnedRef.current = true
    setIsNearBottom(true)
    setIsOpen(false)
  }

  function handleKeyDown(event) {
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      closeWidget()
    }

    if (event.key === 'Tab' && window.matchMedia('(max-width: 767px)').matches) {
      const controls = dialogRef.current.querySelectorAll(
        'button:not(:disabled), a[href], textarea:not(:disabled), [tabindex="0"]',
      )
      const first = controls[0]
      const last = controls[controls.length - 1]
      if (event.shiftKey && (event.target === first || event.target === headingRef.current)) {
        event.preventDefault()
        last?.focus()
      } else if (!event.shiftKey && event.target === last) {
        event.preventDefault()
        first?.focus()
      }
    }
  }

  useEffect(() => {
    if (!isOpen) {
      if (hasOpenedRef.current) launcherRef.current?.focus({ preventScroll: true })
      return
    }
    hasOpenedRef.current = true

    const dialog = dialogRef.current
    const mobile = window.matchMedia('(max-width: 767px)')
    let restoreScrolling = () => {}

    function updateDialog() {
      const focusedElement = dialog.contains(document.activeElement)
        ? document.activeElement
        : headingRef.current

      dialog.close()
      restoreScrolling()

      if (mobile.matches) {
        const previousOverflow = document.body.style.overflow
        document.body.style.overflow = 'hidden'
        restoreScrolling = () => {
          document.body.style.overflow = previousOverflow
        }
        dialog.setAttribute('aria-modal', 'true')
        dialog.showModal()
      } else {
        restoreScrolling = () => {}
        dialog.removeAttribute('aria-modal')
        dialog.show()
      }

      focusedElement?.focus({ preventScroll: true })
      if (pinnedRef.current && messagesRef.current) {
        messagesRef.current.scrollTop = messagesRef.current.scrollHeight
      }
    }

    updateDialog()
    mobile.addEventListener('change', updateDialog)

    return () => {
      mobile.removeEventListener('change', updateDialog)
      restoreScrolling()
      dialog.close()
    }
  }, [isOpen])

  return (
    <div className="chat-widget" lang="vi">
      <button
        ref={launcherRef}
        type="button"
        className="chat-widget__launcher"
        hidden={isOpen}
        aria-label="Mở trợ lý mua sắm AI"
        aria-expanded={isOpen}
        aria-controls={panelId}
        aria-haspopup="dialog"
        title="Trợ lý mua sắm AI"
        onClick={() => setIsOpen(true)}
      >
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M20 11.5a8 8 0 0 1-8 8H4l-2 2v-10a9 9 0 0 1 18 0Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M7 10h8M7 14h5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </button>

      <dialog
        ref={dialogRef}
        id={panelId}
        className="chat-widget__panel"
        aria-labelledby={headingId}
        onCancel={(event) => {
          event.preventDefault()
          closeWidget()
        }}
        onKeyDown={handleKeyDown}
      >
        <header className="chat-widget__header">
          <div className="chat-widget__identity">
            <h2 ref={headingRef} id={headingId} tabIndex={-1} className="chat-widget__title">
              Trợ lý Chạm Tech
            </h2>
            <p className="chat-widget__subtitle">
              {mockMode ? 'Tư vấn sản phẩm · Chế độ Demo' : 'Tư vấn sản phẩm AI'}
            </p>
          </div>
          {messages.length > 0 && (
            <button
              type="button"
              className="chat-widget__reset"
              aria-label="Cuộc trò chuyện mới"
              title="Cuộc trò chuyện mới"
              onClick={resetConversation}
            >
              Làm mới
            </button>
          )}
          <button
            type="button"
            className="chat-widget__close"
            aria-label="Đóng trợ lý mua sắm"
            onClick={closeWidget}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="m6 6 12 12M18 6 6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </button>
        </header>

        <section
          ref={messagesRef}
          className="chat-widget__messages"
          aria-label="Nội dung hội thoại"
          tabIndex={0}
          onScroll={handleScroll}
        >
          {messages.length === 0 && (
            <div className="chat-widget__welcome">
              <div className="chat-widget__message chat-widget__message--assistant">
                <p className="chat-widget__sender">Trợ lý Chạm Tech</p>
                <p>Xin chào! Bạn đang cần tìm laptop, phụ kiện hay thiết bị điện tử nào hôm nay?</p>
              </div>
              <div className="chat-widget__suggestions" aria-label="Gợi ý câu hỏi">
                {QUICK_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    className="chat-widget__chip"
                    onClick={() => submitText(prompt)}
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div
            role="log"
            aria-label="Lịch sử tin nhắn"
            aria-live={isOpen ? 'polite' : 'off'}
            aria-relevant="additions"
            className="chat-widget__history"
          >
            {messages.map((message) => (
              <div key={message.id} className={`chat-widget__message chat-widget__message--${message.role}`}>
                <div className="chat-widget__message-head">
                  <p className="chat-widget__sender">
                    {message.role === 'user' ? 'Bạn' : 'Trợ lý Chạm Tech'}
                  </p>
                  {message.role === 'assistant' && (
                    <span
                      className={`chat-widget__verified-badge ${
                        message.catalogVerified
                          ? 'chat-widget__verified-badge--yes'
                          : 'chat-widget__verified-badge--no'
                      }`}
                    >
                      {message.catalogVerified ? 'Đã xác minh catalog' : 'Tư vấn chung'}
                    </span>
                  )}
                </div>
                <p className="chat-widget__content">{message.content}</p>

                {message.role === 'assistant' && message.products?.length > 0 && (
                  <ul className="chat-widget__products" aria-label="Sản phẩm gợi ý">
                    {message.products.map((product) => {
                      const stockLabel = getAvailabilityLabel(product.availability)
                      return (
                        <li key={product.id} className="chat-widget__product-item">
                          <Link
                            className="chat-widget__product-card"
                            to={`/products/${product.id}`}
                            onClick={() => {
                              if (window.matchMedia('(max-width: 767px)').matches) closeWidget()
                            }}
                          >
                            <div className="chat-widget__product-thumb">
                              {product.primaryImageUrl ? (
                                <img src={product.primaryImageUrl} alt={product.name} loading="lazy" />
                              ) : (
                                <span aria-hidden="true" className="chat-widget__product-placeholder">
                                  CT
                                </span>
                              )}
                            </div>
                            <div className="chat-widget__product-info">
                              <span className="chat-widget__product-name">{product.name}</span>
                              <span className="chat-widget__product-meta">
                                <strong className="chat-widget__product-price">
                                  {formatVndPrice(product.displayPrice)}
                                </strong>
                                {stockLabel && (
                                  <span className="chat-widget__product-stock">{stockLabel}</span>
                                )}
                              </span>
                            </div>
                          </Link>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </div>
            ))}
          </div>

          <p role="status" className="chat-widget__status">
            {isLoading ? 'Đang tìm kiếm và tổng hợp tư vấn…' : ''}
          </p>

          {failedTurn && (
            <div className="chat-widget__error">
              <p role="alert">{failedTurn.errorMessage}</p>
              <Button onClick={retryResponse}>Thử lại</Button>
            </div>
          )}

          <Link className="chat-widget__browse" to="/products">
            Xem tất cả sản phẩm →
          </Link>
        </section>

        <footer className="chat-widget__footer">
          {!isNearBottom && (
            <button type="button" className="chat-widget__latest" onClick={scrollToLatest}>
              Tin nhắn mới nhất ↓
            </button>
          )}
          <form onSubmit={submitMessage}>
            <label className="chat-widget__label" htmlFor={inputId}>
              Nhắn cho trợ lý
            </label>
            <div className="chat-widget__composer">
              <textarea
                ref={inputRef}
                id={inputId}
                className="chat-widget__input"
                rows={2}
                maxLength={MAX_CHAT_MESSAGE_LENGTH}
                placeholder="Hỏi về sản phẩm, giá hoặc so sánh…"
                aria-describedby={hintId}
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={handleComposerKeyDown}
              />
              <Button
                type="submit"
                className="chat-widget__send"
                loading={isLoading}
                disabled={!draft.trim()}
                aria-label="Gửi tin nhắn"
              >
                <span aria-hidden="true">↑</span>
              </Button>
            </div>
            <p id={hintId} className="chat-widget__composer-hint">
              {mockMode ? 'Chế độ Demo · ' : ''}Tối đa 4.000 ký tự. Shift+Enter để xuống dòng.
            </p>
            {draft.length >= 3600 && (
              <p className="chat-widget__composer-hint">
                Còn {MAX_CHAT_MESSAGE_LENGTH - draft.length} ký tự
              </p>
            )}
          </form>
        </footer>
      </dialog>
    </div>
  )
}

export default ChatWidget
