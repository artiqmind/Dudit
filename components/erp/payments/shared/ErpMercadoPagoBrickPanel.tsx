"use client"

import React, { useEffect, useRef, useState } from "react"
import { useTheme } from "next-themes"
import { Badge, Button, IconPlaceholder, InfoCard, Input, Spinner, Barcode } from "@/components/reusable"
import { CheckCircleIcon, CopyIcon, PrinterIcon } from "@/lib/icons"
import { fetchJSONWithCSRF } from "@/lib/utils/fetch-with-csrf"
import { formatCurrency } from "@/lib/utils"
import { useToast } from "@/components/ui/use-toast"
import { checkMercadoPagoPaymentStatusAction, type MpAcceptedPaymentMethods } from "@/app/actions/mercadopago"

type ErpMercadoPagoBrickPanelProps = {
  partnerId: string
  orderId: string
  amount: number
  mpPublicKey: string
  mpAcceptedPaymentMethods?: MpAcceptedPaymentMethods
  items: Array<{
    productId?: string
    variantId?: string
    serviceId?: string
    name: string
    unitPrice: number
    quantity: number
  }>
  customerName?: string
  customerEmail?: string
  onBack: () => void
  onApproved: (payload: {
    mpPaymentId: string
    paymentMethodDisplayName: string
    paymentMethod: string
    amount: number
  }) => void | Promise<void>
  onPendingCreated: (payload: {
    mpPaymentId?: string | null
    paymentMethodDisplayName: string
    paymentMethod: string
    isRedirect?: boolean
  }) => void | Promise<void>
}

export function ErpMercadoPagoBrickPanel({
  partnerId,
  orderId,
  amount,
  mpPublicKey,
  mpAcceptedPaymentMethods,
  items,
  customerName,
  customerEmail,
  onBack,
  onApproved,
  onPendingCreated,
}: ErpMercadoPagoBrickPanelProps) {
  const { toast } = useToast()
  const { theme } = useTheme()
  const isDark = theme === "dark"

  const containerIdRef = useRef(`statusModalMpBrick_${Math.random().toString(36).slice(2, 9)}`)
  const brickControllerRef = useRef<any>(null)
  const paymentQuoteRef = useRef<string | null>(null)
  const initializedRef = useRef(false)

  const [sdkLoaded, setSdkLoaded] = useState(false)
  const [brickReady, setBrickReady] = useState(false)
  const [brickError, setBrickError] = useState<string | null>(null)
  const [isProcessing, setIsProcessing] = useState(false)
  const [step, setStep] = useState<"brick" | "pix" | "boleto" | "mp_redirect" | "error">("brick")
  const [mpPaymentId, setMpPaymentId] = useState<string | null>(null)
  const [pixData, setPixData] = useState<{ qrCode: string; qrCodeBase64: string } | null>(null)
  const [boletoData, setBoletoData] = useState<{ barcode: string; ticketUrl: string } | null>(null)
  const [lastMethodDisplayName, setLastMethodDisplayName] = useState("Mercado Pago")
  const [lastMethodId, setLastMethodId] = useState("mercadopago")
  const [copied, setCopied] = useState(false)
  const [checkingStatus, setCheckingStatus] = useState(false)

  useEffect(() => {
    if (typeof document === "undefined") return
    if (!document.getElementById("mp-security-script")) {
      const securityScript = document.createElement("script")
      securityScript.id = "mp-security-script"
      securityScript.src = "https://www.mercadopago.com/v2/security.js"
      securityScript.setAttribute("view", "checkout")
      securityScript.async = true
      document.body.appendChild(securityScript)
    }
    if ((window as any).MercadoPago) {
      setSdkLoaded(true)
      return
    }
    const existingScript = document.getElementById("mp-js-v2-script") as HTMLScriptElement | null
    if (existingScript) {
      const handleLoad = () => setSdkLoaded(true)
      existingScript.addEventListener("load", handleLoad)
      return () => existingScript.removeEventListener("load", handleLoad)
    }
    const script = document.createElement("script")
    script.id = "mp-js-v2-script"
    script.src = "https://sdk.mercadopago.com/js/v2"
    script.async = true
    script.onload = () => setSdkLoaded(true)
    script.onerror = () => setBrickError("Não foi possível carregar o SDK do Mercado Pago.")
    document.body.appendChild(script)
  }, [])

  const mountBrick = async () => {
    if (typeof window === "undefined" || !(window as any).MercadoPago) {
      setBrickError("Erro ao carregar Mercado Pago.")
      return
    }
    if (!mpPublicKey) {
      setBrickError("Chave pública do Mercado Pago não configurada.")
      return
    }

    try {
      const container = document.getElementById(containerIdRef.current)
      if (!container) return

      const mp = new (window as any).MercadoPago(mpPublicKey, {
        locale: "pt-BR",
        advancedFraudPrevention: true,
      })
      const bricksBuilder = mp.bricks()

      const preferenceData = await fetchJSONWithCSRF<any>("/api/mercadopago/create-preference", {
        method: "POST",
        body: {
          products: items.map((item) => ({
            id: item.productId,
            variant_id: item.variantId || undefined,
            service_id: item.serviceId || undefined,
            name: item.name,
            price: item.unitPrice,
            quantity: item.quantity,
          })),
          partnerId,
          paymentOrderId: orderId,
        },
      })
      paymentQuoteRef.current = preferenceData.payment_quote || null

      const trimmedName = (customerName || "").trim()
      const parts = trimmedName ? trimmedName.split(/\s+/) : []
      const firstName = parts[0] || "Cliente"
      const lastName = parts.slice(1).join(" ") || ""

      const brickController = await bricksBuilder.create("payment", containerIdRef.current, {
        initialization: {
          amount,
          preferenceId: preferenceData.preference_id,
          payer: {
            firstName,
            lastName,
            email: customerEmail || "",
          },
        },
        customization: {
          visual: {
            style: {
              theme: "flat",
              customVariables: isDark
                ? {
                    textPrimaryColor: "#f0f0f0",
                    textSecondaryColor: "#a1a1aa",
                    inputBackgroundColor: "#24252b",
                    formBackgroundColor: "#18181b",
                    baseColor: "#79c325",
                    baseColorFirstVariant: "#85d629",
                    baseColorSecondVariant: "#85d629",
                    errorColor: "#f04438",
                    successColor: "#79c325",
                    outlinePrimaryColor: "#3f3f46",
                    outlineSecondaryColor: "#3f3f46",
                    buttonTextColor: "#FFFFFF",
                    borderRadiusSmall: "6px",
                    borderRadiusMedium: "8px",
                    borderRadiusLarge: "12px",
                    formPadding: "16px",
                  }
                : {
                    textPrimaryColor: "#09211b",
                    textSecondaryColor: "#6b7280",
                    inputBackgroundColor: "#FFFFFF",
                    formBackgroundColor: "#FFFFFF",
                    baseColor: "#79c325",
                    baseColorFirstVariant: "#85d629",
                    baseColorSecondVariant: "#85d629",
                    errorColor: "#f04438",
                    successColor: "#79c325",
                    outlinePrimaryColor: "#ebebeb",
                    outlineSecondaryColor: "#ebebeb",
                    buttonTextColor: "#FFFFFF",
                    borderRadiusSmall: "6px",
                    borderRadiusMedium: "8px",
                    borderRadiusLarge: "12px",
                    formPadding: "16px",
                  },
            },
            texts: { formTitle: "", formSubmit: "Pagar" },
            hidePaymentButton: false,
            hideFormTitle: false,
          },
          paymentMethods: {
            ticket: mpAcceptedPaymentMethods?.boleto === false ? [] : "all",
            bankTransfer: mpAcceptedPaymentMethods?.pix === false ? [] : "all",
            creditCard: mpAcceptedPaymentMethods?.credit_card === false ? [] : "all",
            debitCard: mpAcceptedPaymentMethods?.debit_card === false ? [] : "all",
            mercadoPago: mpAcceptedPaymentMethods?.mercado_pago_wallet === false ? [] : "all",
            atm: mpAcceptedPaymentMethods?.boleto === false ? [] : "all",
          },
        },
        callbacks: {
          onReady: () => setBrickReady(true),
          onSubmit: async (formData: any) => await handleSubmit(formData),
          onError: (error: any) => setBrickError(error?.message || "Erro ao processar pagamento"),
        },
      })

      brickControllerRef.current = brickController
    } catch (err: any) {
      setBrickError(err?.message || "Erro ao inicializar Payment Brick")
    }
  }

  useEffect(() => {
    if (!sdkLoaded || step !== "brick" || initializedRef.current) return
    initializedRef.current = true
    void mountBrick()

    return () => {
      if (brickControllerRef.current) {
        try {
          brickControllerRef.current.unmount()
        } catch {}
        brickControllerRef.current = null
      }
      setBrickReady(false)
      initializedRef.current = false
    }
  }, [sdkLoaded, step])

  const handleSubmit = async (formData: any) => {
    setIsProcessing(true)
    setBrickError(null)
    try {
      const resolvedFormData = formData?.formData || formData || {}
      const selectedMethod = formData?.selectedPaymentMethod || resolvedFormData?.selectedPaymentMethod || ""
      const deviceId = (window as any).MP_DEVICE_SESSION_ID || null

      const responseData = await fetchJSONWithCSRF<any>("/api/mercadopago/process-erp-payment", {
        method: "POST",
        body: {
          orderId,
          paymentFormData: {
            ...resolvedFormData,
            payment_method_id: resolvedFormData?.payment_method_id || selectedMethod || undefined,
          },
          deviceId,
          partnerId,
          amount,
          paymentQuote: paymentQuoteRef.current,
          description: `Venda ERP - ${customerName || "Cliente"}`,
        },
      })

      const paymentId = responseData.mpPaymentId ? String(responseData.mpPaymentId) : null
      if (paymentId) setMpPaymentId(paymentId)

      const status = responseData.paymentStatus
      const paymentMethod = String(responseData.paymentMethod || selectedMethod || "mercadopago")
      const displayName = String(responseData.paymentMethodDisplayName || "Mercado Pago")
      setLastMethodId(paymentMethod)
      setLastMethodDisplayName(displayName)

      if (status === "approved" && paymentId) {
        await onApproved({
          mpPaymentId: paymentId,
          paymentMethodDisplayName: displayName,
          paymentMethod,
          amount,
        })
      } else if (status === "pending" && paymentMethod === "pix" && responseData.pixData?.qrCode) {
        setPixData({
          qrCode: responseData.pixData.qrCode,
          qrCodeBase64: responseData.pixData.qrCodeBase64,
        })
        setStep("pix")
        await onPendingCreated({ mpPaymentId: paymentId, paymentMethodDisplayName: displayName, paymentMethod })
      } else if (
        status === "pending" &&
        (paymentMethod === "bolbradesco" || paymentMethod === "boleto" || paymentMethod === "ticket") &&
        (responseData.boletoData?.barcode || responseData.boletoData?.ticketUrl)
      ) {
        setBoletoData(responseData.boletoData)
        setStep("boleto")
        await onPendingCreated({ mpPaymentId: paymentId, paymentMethodDisplayName: displayName, paymentMethod })
      } else if (status === "in_process" || status === "pending") {
        const isRedirectPayment = [
          "account_money",
          "consumer_credits",
          "onboarding_credits",
          "wallet_purchase",
          "mercadopago",
        ].includes(paymentMethod)
        setStep(isRedirectPayment ? "mp_redirect" : "brick")
        await onPendingCreated({
          mpPaymentId: paymentId,
          paymentMethodDisplayName: displayName,
          paymentMethod,
          isRedirect: isRedirectPayment,
        })
      } else {
        setBrickError(`Pagamento não aprovado. Status: ${status || "desconhecido"}`)
        setStep("error")
      }
    } catch (err: any) {
      setBrickError(err?.message || "Falha ao processar o pagamento.")
      setStep("error")
    } finally {
      setIsProcessing(false)
    }
  }

  const handleCheckStatus = async () => {
    if (!mpPaymentId) return
    setCheckingStatus(true)
    try {
      const res = await checkMercadoPagoPaymentStatusAction(mpPaymentId)
      if (res && "success" in res && res.success) {
        if (res.status === "approved") {
          toast({ title: "Pagamento confirmado!", description: "O pagamento foi aprovado no Mercado Pago." })
          await onApproved({
            mpPaymentId,
            paymentMethodDisplayName: lastMethodDisplayName,
            paymentMethod: lastMethodId,
            amount,
          })
        } else {
          toast({ title: "Aguardando pagamento", description: "O pagamento ainda consta como pendente." })
        }
      } else {
        toast({
          title: "Erro ao verificar",
          description: (res && "error" in res ? res.error : null) || "Não foi possível consultar o status.",
          variant: "destructive",
        })
      }
    } catch {
      toast({ title: "Erro", description: "Ocorreu um erro ao verificar o pagamento.", variant: "destructive" })
    } finally {
      setCheckingStatus(false)
    }
  }

  if (step === "pix" && pixData) {
    return (
      <div className="flex flex-col items-center gap-4">
        <div className="flex items-center gap-2">
          <img src="/images/icons/payments/MercadoPago.png" alt="Mercado Pago" className="w-6 h-6 object-contain" />
          <h4 className="text-sm font-bold text-brand-dark dark:text-dark-heading flex items-center gap-2">
            Pix Mercado Pago
            <Badge variant="orange">Pendente</Badge>
          </h4>
        </div>
        {pixData.qrCodeBase64 && (
          <div className="w-48 h-48 p-2 bg-white flex items-center justify-center rounded-xl border border-brand-border">
            <img src={`data:image/png;base64,${pixData.qrCodeBase64}`} alt="PIX QR Code" className="w-full h-full object-contain" />
          </div>
        )}
        <span className="text-xl font-bold text-brand-dark dark:text-dark-heading">{formatCurrency(amount)}</span>
        <div className="w-full max-w-md flex gap-2">
          <Input variant="full-rounded" readOnly value={pixData.qrCode} className="flex-1 h-10 truncate" />
          <Button
            variant="outline"
            size="sm"
            className="h-10 w-10 shrink-0 p-0"
            onClick={() => {
              navigator.clipboard.writeText(pixData.qrCode)
              setCopied(true)
              toast({ title: "Copiado!", description: "Código Pix copiado." })
              setTimeout(() => setCopied(false), 2000)
            }}
          >
            {copied ? <CheckCircleIcon size={16} className="text-brand-green" /> : <CopyIcon size={16} />}
          </Button>
        </div>
        <div className="flex gap-2 w-full max-w-md">
          <Button variant="outline" className="flex-1 h-11" onClick={onBack}>
            Voltar
          </Button>
          <Button className="flex-1 h-11" onClick={handleCheckStatus} isLoading={checkingStatus}>
            Verificar pagamento
          </Button>
        </div>
      </div>
    )
  }

  if (step === "boleto" && boletoData) {
    return (
      <div className="flex flex-col items-center gap-4">
        <div className="flex items-center gap-2">
          <img src="/images/icons/payments/MercadoPago.png" alt="Mercado Pago" className="w-6 h-6 object-contain" />
          <h4 className="text-sm font-bold text-brand-dark dark:text-dark-heading flex items-center gap-2">
            Boleto Mercado Pago
            <Badge variant="orange">Pendente</Badge>
          </h4>
        </div>
        {boletoData.barcode && (
          <div className="w-full max-w-md overflow-hidden bg-white flex justify-center rounded-xl border border-brand-border p-2">
            <Barcode value={boletoData.barcode} format="CODE128" width={1.5} height={50} displayValue={false} margin={5} className="w-full max-w-sm" />
          </div>
        )}
        <span className="text-xl font-bold text-brand-dark dark:text-dark-heading">{formatCurrency(amount)}</span>
        <div className="w-full max-w-md flex gap-2">
          <Input variant="full-rounded" readOnly value={boletoData.barcode} className="flex-1 h-10 truncate" />
          <Button
            variant="outline"
            size="sm"
            className="h-10 w-10 shrink-0 p-0"
            onClick={() => {
              navigator.clipboard.writeText(boletoData.barcode)
              setCopied(true)
              toast({ title: "Copiado!", description: "Linha digitável copiada." })
              setTimeout(() => setCopied(false), 2000)
            }}
          >
            {copied ? <CheckCircleIcon size={16} className="text-brand-green" /> : <CopyIcon size={16} />}
          </Button>
          {boletoData.ticketUrl && (
            <Button
              variant="outline"
              size="sm"
              className="h-10 w-10 shrink-0 p-0"
              onClick={() => window.open(boletoData.ticketUrl, "_blank")}
            >
              <PrinterIcon size={16} />
            </Button>
          )}
        </div>
        <div className="flex gap-2 w-full max-w-md">
          <Button variant="outline" className="flex-1 h-11" onClick={onBack}>
            Voltar
          </Button>
          <Button className="flex-1 h-11" onClick={handleCheckStatus} isLoading={checkingStatus}>
            Verificar pagamento
          </Button>
        </div>
      </div>
    )
  }

  if (step === "mp_redirect") {
    return (
      <div className="flex flex-col items-center justify-center py-8 gap-4 text-center">
        <div className="w-16 h-16 rounded-full bg-[#00b1ea]/10 flex items-center justify-center">
          <img src="/images/icons/payments/MercadoPago.png" alt="Mercado Pago" className="w-8 h-8 object-contain" />
        </div>
        <h3 className="text-lg font-bold text-brand-dark dark:text-dark-heading">Pagamento iniciado no Mercado Pago</h3>
        <InfoCard
          color="blue"
          message="O pagamento está sendo processado no Mercado Pago. Assim que for concluído, o status será atualizado automaticamente."
        />
        <div className="flex gap-2 w-full max-w-md">
          <Button variant="outline" className="flex-1 h-11" onClick={onBack}>
            Voltar
          </Button>
          {mpPaymentId && (
            <Button className="flex-1 h-11" onClick={handleCheckStatus} isLoading={checkingStatus}>
              Verificar pagamento
            </Button>
          )}
        </div>
      </div>
    )
  }

  if (step === "error") {
    return (
      <div className="flex flex-col items-center justify-center py-8 gap-4 text-center">
        <IconPlaceholder
          placeholderType="image"
          imageSrc="/images/mascots/Ops.png"
          imageAlt="Erro ao processar pagamento"
          title="Não foi possível concluir"
          subtitle={brickError || "Ocorreu um erro ao processar o pagamento."}
          buttons={[
            { text: "Voltar", action: onBack, variant: "outline" },
            {
              text: "Tentar novamente",
              action: () => {
                setBrickError(null)
                initializedRef.current = false
                setBrickReady(false)
                setStep("brick")
              },
              variant: "default",
            },
          ]}
        />
      </div>
    )
  }

  return (
    <div className="relative w-full flex flex-col gap-3">
      {!brickReady && !brickError && (
        <div className="flex flex-col items-center justify-center py-12 gap-3">
          <Spinner size={28} className="text-brand-green" />
          <p className="text-sm font-medium text-brand-inactive-text">Carregando checkout Mercado Pago...</p>
        </div>
      )}
      {brickError && (
        <div className="flex flex-col items-center justify-center py-8 gap-3 text-center">
          <InfoCard color="orange" message={brickError} />
          <Button
            variant="outline"
            onClick={() => {
              setBrickError(null)
              initializedRef.current = false
              setBrickReady(false)
              void mountBrick()
            }}
          >
            Tentar novamente
          </Button>
        </div>
      )}
      {isProcessing && (
        <div className="absolute inset-0 bg-white/80 dark:bg-dark-surface/80 z-50 flex flex-col items-center justify-center gap-3 rounded-xl">
          <Spinner size={28} className="text-brand-green" />
          <p className="text-sm font-medium text-brand-inactive-text">Processando pagamento...</p>
        </div>
      )}
      <div id={containerIdRef.current} className="w-full" />
    </div>
  )
}
