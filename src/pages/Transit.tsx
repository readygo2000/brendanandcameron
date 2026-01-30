import { AppLayout } from "@/components/layout/AppLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Train, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function Transit() {
  return (
    <AppLayout>
      <div className="space-y-6">
        {/* Header */}
        <div>
          <h1 className="text-2xl font-black uppercase tracking-tight text-foreground">
            Transit
          </h1>
          <p className="text-muted-foreground">Getting around Chicago using public transit</p>
        </div>

        {/* CTA Info Card */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Train className="h-5 w-5 text-primary" />
              Chicago Transit Authority (CTA)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-muted-foreground">
              Information about paying for and using the Chicago Transit Authority coming soon. 
              Check the live arrivals below for nearby bus and train stops.
            </p>
            <Button variant="outline" asChild>
              <a 
                href="https://www.transitchicago.com" 
                target="_blank" 
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2"
              >
                <ExternalLink className="h-4 w-4" />
                Visit CTA Website
              </a>
            </Button>
          </CardContent>
        </Card>

        {/* Embedded CTA Display */}
        <Card>
          <CardHeader>
            <CardTitle>Live Arrivals</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="w-full overflow-hidden border-3 border-foreground bg-background">
              <iframe
                src="http://www.transitchicago.com/diydisplay/?s1=59&n1=126+-+Jackson+%26+Racine&s2=436&n2=20+-+Madison+%26+Racine+&s3=40470&size=small&alerts=126,20,Blue&w=0&tto=n"
                title="CTA Live Arrivals"
                className="w-full min-h-[400px] border-0"
                sandbox="allow-scripts allow-same-origin"
              />
            </div>
          </CardContent>
        </Card>
      </div>
    </AppLayout>
  );
}
